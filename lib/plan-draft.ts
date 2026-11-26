import type { ChatMessage } from "./generation-types";

export const START_PLAN_KEY = "forge-start-plan";

export type PlanChoice = {
  id: string;
  question: string;
  options: string[];
};

export type PlanDraft = {
  summary: string;
  choices: PlanChoice[];
  note: string;
};

export function parsePlanDraft(text: string): PlanDraft {
  const fallback: PlanDraft = { summary: text.trim(), choices: [], note: "" };
  const match = text.match(/\{[\s\S]*\}/);
  if (!match) return fallback;

  try {
    const data = JSON.parse(match[0]) as {
      summary?: unknown;
      choices?: unknown;
      note?: unknown;
    };
    const choices = Array.isArray(data.choices)
      ? data.choices
          .flatMap((item) => {
            if (!item || typeof item !== "object") return [];
            const choice = item as { id?: unknown; question?: unknown; options?: unknown };
            const options = Array.isArray(choice.options)
              ? choice.options
                  .map((option) => String(option).trim())
                  .filter(Boolean)
                  .slice(0, 4)
              : [];
            const question = String(choice.question || "").trim();
            if (!question || options.length < 2) return [];
            return [{ id: String(choice.id || question).trim().slice(0, 40), question, options }];
          })
          .slice(0, 3)
      : [];
    const summary = String(data.summary || "").trim();
    return {
      summary: summary || fallback.summary,
      choices,
      note: String(data.note || "").trim(),
    };
  } catch {
    return fallback;
  }
}

export function composePlanReply(
  draft: PlanDraft,
  selections: Record<string, string>,
  extra: string,
) {
  const lines = draft.choices
    .filter((choice) => selections[choice.id])
    .map((choice) => `${choice.question}：${selections[choice.id]}`);
  if (extra.trim()) lines.push(extra.trim());
  return lines.join("\n");
}

export function formatApprovedPlan(
  prompt: string,
  draft: PlanDraft,
  selections: Record<string, string>,
  extra: string,
) {
  const lines = [`用户目标：${prompt}`, "", `已确认的理解：${draft.summary}`];
  const chosen = draft.choices.filter((choice) => selections[choice.id]);
  if (chosen.length) {
    lines.push("", "用户的选择：");
    for (const choice of chosen) lines.push(`- ${choice.question}：${selections[choice.id]}`);
  }
  if (extra.trim()) lines.push("", `用户补充：${extra.trim()}`);
  return lines.join("\n");
}

export function formatStartMessages(
  messages: ChatMessage[],
  draft: PlanDraft,
  selections: Record<string, string>,
  extra: string,
): ChatMessage[] {
  const chosen = draft.choices
    .filter((choice) => selections[choice.id])
    .map((choice) => `${choice.question}：${selections[choice.id]}`);
  const parts = ["已确认，按这些开始做。", draft.summary];
  if (chosen.length) parts.push(chosen.map((line) => `· ${line}`).join("\n"));
  if (extra.trim()) parts.push(`补充：${extra.trim()}`);
  const history = messages.at(-1)?.role === "assistant" ? messages.slice(0, -1) : messages;
  return [...history, { role: "assistant", content: parts.join("\n\n") }];
}
