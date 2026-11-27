import { STYLE_HINTS, SYSTEM_PROMPTS, formatHistory } from "./agent-prompts";
import {
  DIMENSION_LABELS,
  FUSED_STYLE,
  REVIEW_DIMENSIONS,
  type AgentId,
  type FusionRequest,
  type FusionSource,
  type GenerateRequest,
  type GenerationEvent,
  type LaneInfo,
  type ReviewDimension,
  type ReviewResult,
} from "./generation-types";
import { extractHtml } from "./html-utils";
import { streamChat } from "./openai-stream";

type Emit = (event: GenerationEvent) => void;

const MAX_REPAIR_ATTEMPTS = 3;

const clampScore = (value: unknown) => Math.max(0, Math.min(100, Number(value) || 0));

const clampReview = (value: Partial<ReviewResult>): ReviewResult => {
  const dimensions: Partial<Record<ReviewDimension, number>> = {};
  const highlights: Partial<Record<ReviewDimension, string>> = {};
  for (const dimension of REVIEW_DIMENSIONS) {
    const score = value.dimensions?.[dimension];
    if (score !== undefined && score !== null) dimensions[dimension] = clampScore(score);
    const highlight = value.highlights?.[dimension];
    if (highlight) highlights[dimension] = String(highlight);
  }
  return {
    pass: Boolean(value.pass),
    score: clampScore(value.score),
    issues: Array.isArray(value.issues) ? value.issues.map(String) : [],
    summary: String(value.summary || "审查完成"),
    ...(Object.keys(dimensions).length ? { dimensions } : {}),
    ...(Object.keys(highlights).length ? { highlights } : {}),
  };
};

const parseJson = <T>(text: string, fallback: T): T => {
  try {
    const match = text.match(/\{[\s\S]*\}/);
    return match ? (JSON.parse(match[0]) as T) : fallback;
  } catch {
    return fallback;
  }
};

const modelNames = () =>
  (process.env.OPENAI_MODELS || "")
    .split(",")
    .map((name) => name.trim())
    .filter(Boolean);

async function runStage(
  agent: AgentId,
  system: string,
  user: string,
  emit: Emit,
  signal: AbortSignal,
  lane?: LaneInfo,
  temperature?: number,
) {
  emit({ type: "stage_start", agent, ...lane });
  const output = await streamChat(
    [
      { role: "system", content: system },
      { role: "user", content: user },
    ],
    {
      model: lane?.model,
      temperature,
      signal,
      onToken: (text) => emit({ type: "token", agent, text, ...lane }),
      onReasoning: (text) => emit({ type: "token", agent, text, reasoning: true, ...lane }),
    },
  );
  emit({ type: "stage_end", agent, output, ...lane });
  return output;
}

async function reviewHtml(
  requirement: string,
  html: string,
  emit: Emit,
  signal: AbortSignal,
  lane?: LaneInfo,
) {
  const output = await runStage(
    "reviewer",
    SYSTEM_PROMPTS.reviewer,
    `需求：\n${requirement}\n\n待审查 HTML：\n${html}`,
    emit,
    signal,
    lane,
    0.2,
  );
  const result = clampReview(
    parseJson<Partial<ReviewResult>>(output, {
      pass: false,
      score: 60,
      issues: ["审查结果无法解析"],
      summary: "模型未返回合法 JSON",
    }),
  );
  emit({ type: "review", result, ...lane });
  return result;
}

async function engineerHtml(
  input: string,
  emit: Emit,
  signal: AbortSignal,
  lane?: LaneInfo,
  temperature = 0.6,
  system: string = SYSTEM_PROMPTS.engineer,
) {
  const output = await runStage(
    "engineer",
    system,
    input,
    emit,
    signal,
    lane,
    temperature,
  );
  const html = extractHtml(output);
  emit({ type: "html", html, ...lane });
  return html;
}

async function reviewAndRepair(
  requirement: string,
  initialHtml: string,
  emit: Emit,
  signal: AbortSignal,
  lane?: LaneInfo,
) {
  let html = initialHtml;
  let review = await reviewHtml(requirement, html, emit, signal, lane);

  for (let attempt = 1; !review.pass && attempt <= MAX_REPAIR_ATTEMPTS; attempt += 1) {
    const issues = review.issues.length ? review.issues : [review.summary];
    html = await engineerHtml(
      `请根据最新审查结果继续修复现有 HTML，并返回完整 HTML，不要只返回补丁。
这是第 ${attempt}/${MAX_REPAIR_ATTEMPTS} 次自动修复。

原始需求：
${requirement}

当前审查得分：${review.score}
审查总结：${review.summary}
待修复问题：
- ${issues.join("\n- ")}

现有 HTML：
${html}`,
      emit,
      signal,
      lane,
      0.35,
    );
    review = await reviewHtml(requirement, html, emit, signal, lane);
  }

  if (!review.pass) {
    emit({
      type: "repair_exhausted",
      attempts: MAX_REPAIR_ATTEMPTS,
      result: review,
      ...lane,
    });
  }

  return { html, review };
}

async function planGeneration(
  request: GenerateRequest,
  emit: Emit,
  signal: AbortSignal,
) {
  const history = formatHistory(request.history);
  const scene = request.currentHtml
    ? "场景：用户正在修改一个已经做好的页面。只确认这次改动要定下来的点，不要重做整个产品。"
    : "场景：这是一个新应用。先把会改变结果的需求点确认清楚。";
  await runStage(
    "product",
    SYSTEM_PROMPTS.plan,
    `${scene}\n\n对话：\n${history || `用户：${request.prompt}`}`,
    emit,
    signal,
    undefined,
    0.3,
  );
}

async function implementApprovedPlan(
  request: GenerateRequest,
  emit: Emit,
  signal: AbortSignal,
) {
  const brief = `已确认计划：\n${request.approvedPlan}\n\n原始需求：${request.prompt}`;
  if (!request.currentHtml && (request.race === 2 || request.race === 3)) {
    const models = modelNames();
    const count = request.race === 3 ? 3 : 2;
    const results = await Promise.all(
      Array.from({ length: count }, async (_, index) => {
        const style = STYLE_HINTS[index];
        const lane: LaneInfo = {
          lane: index + 1,
          model: models[index % models.length] || process.env.OPENAI_MODEL || "默认模型",
          style: style.style,
        };
        const html = await engineerHtml(
          `${style.hint}\n${brief}`,
          emit,
          signal,
          lane,
          style.temperature,
        );
        const result = await reviewAndRepair(request.prompt, html, emit, signal, lane);
        return { lane, review: result.review };
      }),
    );
    const winner = results.sort((a, b) => b.review.score - a.review.score)[0];
    emit({ type: "recommend", ...winner.lane });
    return;
  }

  const html = await engineerHtml(
    request.currentHtml
      ? `${brief}\n\n现有 HTML：\n${request.currentHtml}\n请基于现有 HTML 完成修改并返回完整 HTML。`
      : brief,
    emit,
    signal,
  );
  await reviewAndRepair(request.prompt, html, emit, signal);
}

async function standardGeneration(
  request: GenerateRequest,
  emit: Emit,
  signal: AbortSignal,
) {
  const product = await runStage(
    "product",
    SYSTEM_PROMPTS.product,
    `用户需求：${request.prompt}`,
    emit,
    signal,
  );
  const architecture = await runStage(
    "architect",
    SYSTEM_PROMPTS.architect,
    `原始需求：${request.prompt}\n\n产品需求：\n${product}`,
    emit,
    signal,
  );
  const html = await engineerHtml(
    `原始需求：${request.prompt}\n\n产品需求：\n${product}\n\n架构方案：\n${architecture}`,
    emit,
    signal,
  );
  await reviewAndRepair(product, html, emit, signal);
}

async function modificationGeneration(
  request: GenerateRequest,
  emit: Emit,
  signal: AbortSignal,
) {
  const history = formatHistory(request.history);
  const scopeOutput = await runStage(
    "product",
    SYSTEM_PROMPTS.scope,
    `修改要求：${request.prompt}\n\n近期对话：\n${history}\n\n现有 HTML：\n${request.currentHtml}`,
    emit,
    signal,
    undefined,
    0.2,
  );
  const decision = parseJson<{ scope: "minor" | "major"; plan: string }>(scopeOutput, {
    scope: "major",
    plan: request.prompt,
  });
  let architecture = "";
  if (decision.scope === "major") {
    architecture = await runStage(
      "architect",
      SYSTEM_PROMPTS.architect,
      `修改计划：${decision.plan}\n\n现有 HTML：\n${request.currentHtml}`,
      emit,
      signal,
    );
  }
  const html = await engineerHtml(
    `基于现有 HTML 完成修改并返回完整 HTML。\n修改要求：${request.prompt}\n修改计划：${
      decision.plan
    }\n${architecture ? `新架构：${architecture}\n` : ""}\n现有 HTML：\n${request.currentHtml}`,
    emit,
    signal,
  );
  await reviewAndRepair(request.prompt, html, emit, signal);
}

async function raceGeneration(
  request: GenerateRequest,
  emit: Emit,
  signal: AbortSignal,
) {
  const product = await runStage(
    "product",
    SYSTEM_PROMPTS.product,
    `用户需求：${request.prompt}`,
    emit,
    signal,
  );
  const architecture = await runStage(
    "architect",
    SYSTEM_PROMPTS.architect,
    `原始需求：${request.prompt}\n\n产品需求：\n${product}`,
    emit,
    signal,
  );
  const models = modelNames();
  const count = request.race === 3 ? 3 : 2;
  const results = await Promise.all(
    Array.from({ length: count }, async (_, index) => {
      const style = STYLE_HINTS[index];
      const lane: LaneInfo = {
        lane: index + 1,
        model: models[index % models.length] || process.env.OPENAI_MODEL || "默认模型",
        style: style.style,
      };
      const html = await engineerHtml(
        `${style.hint}\n原始需求：${request.prompt}\n\n产品需求：${product}\n\n架构方案：${architecture}`,
        emit,
        signal,
        lane,
        style.temperature,
      );
      const result = await reviewAndRepair(product, html, emit, signal, lane);
      return { lane, review: result.review };
    }),
  );
  const winner = results.sort((a, b) => b.review.score - a.review.score)[0];
  emit({ type: "recommend", ...winner.lane });
}

const fusionPlan = (fusion: FusionRequest) => {
  const base = fusion.sources.find((source) => source.lane === fusion.baseLane) || fusion.sources[0];
  const donors = new Map<number, FusionSource>();
  const notes = REVIEW_DIMENSIONS.flatMap((dimension) => {
    const source = fusion.sources.find((item) => item.lane === fusion.picks[dimension]);
    if (!source || source.lane === base.lane) return [];
    donors.set(source.lane, source);
    const highlight = source.review.highlights?.[dimension] || "该维度得分最高，请对比底稿找出差异后吸收";
    return [`- ${DIMENSION_LABELS[dimension]}：采用第 ${source.lane} 路（${source.style}）的做法。${highlight}`];
  });
  const lane: LaneInfo = {
    lane: Math.max(...fusion.sources.map((source) => source.lane)) + 1,
    model: process.env.OPENAI_MODEL || "Forge Mock",
    style: FUSED_STYLE,
  };
  return { base, donors: [...donors.values()], notes, lane };
};

function finishFusion(
  fusion: FusionRequest,
  lane: LaneInfo,
  review: ReviewResult,
  emit: Emit,
) {
  const best = [...fusion.sources].sort((a, b) => b.review.score - a.review.score)[0];
  const improved = review.score > best.review.score;
  emit({
    type: "fusion",
    lane: lane.lane,
    score: review.score,
    baselineLane: best.lane,
    baselineScore: best.review.score,
    improved,
  });
  emit(
    improved
      ? { type: "recommend", ...lane }
      : { type: "recommend", lane: best.lane, style: best.style },
  );
}

async function fuseGeneration(
  prompt: string,
  fusion: FusionRequest,
  emit: Emit,
  signal: AbortSignal,
) {
  const { base, donors, notes, lane } = fusionPlan(fusion);
  const donorSections = donors
    .map((source) => `### 第 ${source.lane} 路（${source.style}）\n${source.html}`)
    .join("\n\n");
  const html = await engineerHtml(
    `原始需求：${prompt}

底稿：第 ${base.lane} 路（${base.style}），审查 ${base.review.score} 分。
${notes.length ? `需要从其他方案吸收的优点：\n${notes.join("\n")}` : "各维度都以底稿为最好，请只修复底稿的审查问题。"}
${base.review.issues.length ? `\n底稿待修复问题：\n- ${base.review.issues.join("\n- ")}\n` : ""}
底稿 HTML：
${base.html}
${donorSections ? `\n参考方案 HTML：\n${donorSections}` : ""}`,
    emit,
    signal,
    lane,
    0.4,
    SYSTEM_PROMPTS.fusion,
  );
  const { review } = await reviewAndRepair(prompt, html, emit, signal, lane);
  finishFusion(fusion, lane, review, emit);
}

const sleep = (ms: number, signal: AbortSignal) =>
  new Promise<void>((resolve, reject) => {
    const timer = setTimeout(resolve, ms);
    signal.addEventListener(
      "abort",
      () => {
        clearTimeout(timer);
        reject(new DOMException("Aborted", "AbortError"));
      },
      { once: true },
    );
  });

async function mockStage(
  agent: AgentId,
  output: string,
  emit: Emit,
  signal: AbortSignal,
  lane?: LaneInfo,
) {
  emit({ type: "stage_start", agent, ...lane });
  for (const char of output) {
    await sleep(2, signal);
    emit({ type: "token", agent, text: char, ...lane });
  }
  emit({ type: "stage_end", agent, output, ...lane });
}

const escapeHtml = (value: string) =>
  value.replace(/[<>&"']/g, (char) => ({
    "<": "&lt;",
    ">": "&gt;",
    "&": "&amp;",
    '"': "&quot;",
    "'": "&#39;",
  })[char] || char);

const mockHtml = (prompt: string, style: string, index = 0, notes: string[] = []) => {
  const palettes = [
    ["#4f46e5", "#eef2ff"],
    ["#ea580c", "#fff7ed"],
    ["#0f766e", "#f0fdfa"],
  ];
  const [accent, soft] = palettes[index % palettes.length];
  const safePrompt = escapeHtml(prompt);
  const fusedFrom = notes.length
    ? `<div class="card" style="margin-top:22px"><b>融合来源</b><p>${notes.map(escapeHtml).join("<br>")}</p></div>`
    : "";
  return `<!doctype html>
<html lang="zh-CN"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Forge 示例应用</title><style>
*{box-sizing:border-box}body{margin:0;font-family:Inter,"PingFang SC",sans-serif;background:${soft};color:#172033}
.shell{max-width:920px;margin:auto;padding:56px 24px}.hero{background:white;border:1px solid #dfe3ea;border-radius:24px;padding:40px;box-shadow:0 16px 50px #18213a12}
.tag{display:inline-block;background:${soft};color:${accent};padding:7px 12px;border-radius:99px;font-weight:700;font-size:13px}
h1{font-size:clamp(32px,6vw,58px);line-height:1.05;margin:22px 0 14px}p{color:#64748b;line-height:1.7}
.grid{display:grid;grid-template-columns:repeat(3,1fr);gap:14px;margin-top:28px}.card{padding:20px;border-radius:16px;background:#f8fafc;border:1px solid #e5e7eb}
button{margin-top:28px;border:0;border-radius:12px;padding:13px 18px;background:${accent};color:white;font-weight:700;cursor:pointer}
@media(max-width:640px){.grid{grid-template-columns:1fr}.hero{padding:24px}}
</style></head><body><main class="shell"><section class="hero"><span class="tag">${style}方案 · 模拟生成</span>
<h1>你的想法，已经可以体验</h1><p>${safePrompt}</p><div class="grid">
<div class="card"><b>清晰结构</b><p>响应式页面与明确的信息层级。</p></div>
<div class="card"><b>即时交互</b><p>点击按钮即可体验内联 JavaScript。</p></div>
<div class="card"><b>单文件交付</b><p>无需后端依赖，可直接部署。</p></div></div>${fusedFrom}
<button id="action">立即体验</button><p id="result" aria-live="polite"></p></section></main>
<script>document.querySelector('#action').onclick=()=>{document.querySelector('#result').textContent='✓ 交互运行正常，欢迎继续提出修改。'}</script></body></html>`;
};

const MOCK_DIMENSIONS: Pick<ReviewResult, "dimensions" | "highlights">[] = [
  {
    dimensions: { visual: 93, interaction: 82, completeness: 86, robustness: 91 },
    highlights: {
      visual: "大面积留白配合细描边卡片，层次克制清晰",
      interaction: "",
      completeness: "",
      robustness: "",
    },
  },
  {
    dimensions: { visual: 92, interaction: 97, completeness: 95, robustness: 92 },
    highlights: {
      visual: "",
      interaction: "按钮点击后有即时文字反馈和过渡动效",
      completeness: "",
      robustness: "按钮事件做了空值判断，窄屏下布局不溢出",
    },
  },
  {
    dimensions: { visual: 88, interaction: 90, completeness: 97, robustness: 89 },
    highlights: {
      visual: "",
      interaction: "",
      completeness: "三张功能卡片完整覆盖需求要点",
      robustness: "",
    },
  },
];

async function mockFusion(
  prompt: string,
  fusion: FusionRequest,
  emit: Emit,
  signal: AbortSignal,
) {
  const { base, notes, lane } = fusionPlan(fusion);
  const visualSource = fusion.sources.find((source) => source.lane === fusion.picks.visual) || base;
  const html = mockHtml(prompt, FUSED_STYLE, visualSource.lane - 1, [
    `底稿：第 ${base.lane} 路（${base.style}）`,
    ...notes.map((note) => note.replace(/^- /, "")),
  ]);
  await mockStage("engineer", `\`\`\`html\n${html}\n\`\`\``, emit, signal, lane);
  emit({ type: "html", html, ...lane });
  const dimensions: Partial<Record<ReviewDimension, number>> = {};
  for (const dimension of REVIEW_DIMENSIONS) {
    const picked = fusion.sources.find((source) => source.lane === fusion.picks[dimension]) || base;
    dimensions[dimension] = picked.review.dimensions?.[dimension] ?? picked.review.score;
  }
  const values = Object.values(dimensions);
  const result: ReviewResult = {
    pass: true,
    score: Math.round(values.reduce((sum, value) => sum + value, 0) / values.length),
    issues: [],
    summary: "融合版保留了底稿结构，并吸收了各路方案的优势维度。",
    dimensions,
  };
  await mockStage("reviewer", JSON.stringify(result), emit, signal, lane);
  emit({ type: "review", result, ...lane });
  finishFusion(fusion, lane, result, emit);
}

async function mockPipeline(request: GenerateRequest, emit: Emit, signal: AbortSignal) {
  if (request.mode === "plan") {
    await mockStage(
      "product",
      '{"summary":"做一个可以直接使用的单页应用，先把关键选择定下来。","choices":[{"id":"tone","question":"页面更偏向哪种感觉？","options":["清爽简洁","信息更全","强调操作"]}],"note":"如果有必须出现的内容，可以直接补充。"}',
      emit,
      signal,
    );
    return;
  }

  if (request.mode === "fast") {
    const html = mockHtml(request.prompt, "快速", 0);
    await mockStage("engineer", `\`\`\`html\n${html}\n\`\`\``, emit, signal);
    emit({ type: "html", html });
    return;
  }

  if (!request.approvedPlan) {
    const product = request.currentHtml
      ? '{"scope":"minor","plan":"保留现有结构并落实本次修改"}'
      : "### 需求要点\n- 聚焦用户目标\n- 提供清晰的核心操作\n- 页面响应式且可直接使用";
    await mockStage("product", product, emit, signal);
    if (!request.currentHtml || product.includes('"major"')) {
      await mockStage(
        "architect",
        "### 页面结构\n- 首屏目标与主要操作\n- 三个功能信息卡片\n- 轻量状态反馈\n\n数据和交互均在浏览器内完成。",
        emit,
        signal,
      );
    }
  }

  const count = !request.currentHtml && request.race ? request.race : 1;
  const lanes = Array.from({ length: count }, (_, index) => {
    const style = STYLE_HINTS[index];
    return {
      lane: index + 1,
      model: modelNames()[index] || "Forge Mock",
      style: style.style,
    };
  });
  const scores = [88, 94, 91];
  await Promise.all(
    lanes.map(async (lane, index) => {
      const info = count > 1 ? lane : undefined;
      const html = mockHtml(request.prompt, lane.style, index);
      await mockStage("engineer", `\`\`\`html\n${html}\n\`\`\``, emit, signal, info);
      emit({ type: "html", html, ...info });
      const result: ReviewResult = {
        pass: true,
        score: scores[index],
        issues: [],
        summary: "核心功能、响应式布局和交互均通过检查。",
        ...MOCK_DIMENSIONS[index],
      };
      await mockStage("reviewer", JSON.stringify(result), emit, signal, info);
      emit({ type: "review", result, ...info });
    }),
  );
  if (count > 1) {
    const winner = lanes[scores.slice(0, count).indexOf(Math.max(...scores.slice(0, count)))];
    emit({ type: "recommend", ...winner });
  }
}

export async function runGeneration(
  request: GenerateRequest,
  emit: Emit,
  signal: AbortSignal,
) {
  if (request.fusion) {
    const fuse = process.env.OPENAI_API_KEY ? fuseGeneration : mockFusion;
    await fuse(request.prompt, request.fusion, emit, signal);
    return;
  }
  if (!process.env.OPENAI_API_KEY) {
    await mockPipeline(request, emit, signal);
    return;
  }
  if (request.approvedPlan) {
    await implementApprovedPlan(request, emit, signal);
  } else if (request.mode === "plan") {
    await planGeneration(request, emit, signal);
  } else if (request.mode === "fast") {
    await engineerHtml(
      request.currentHtml
        ? `修改要求：${request.prompt}\n\n现有 HTML：\n${request.currentHtml}`
        : `用户需求：${request.prompt}`,
      emit,
      signal,
    );
  } else if (request.currentHtml) {
    await modificationGeneration(request, emit, signal);
  } else if (request.race === 2 || request.race === 3) {
    await raceGeneration(request, emit, signal);
  } else {
    await standardGeneration(request, emit, signal);
  }
}
