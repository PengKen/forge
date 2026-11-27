"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { FormEvent, useCallback, useEffect, useRef, useState } from "react";
import {
  ArrowLeft,
  ChevronDown,
  History,
  MessageSquare,
  Plus,
  Send,
  Square,
  Store,
  Trash2,
  Upload,
} from "lucide-react";
import {
  DIMENSION_LABELS,
  FUSED_STYLE,
  REVIEW_DIMENSIONS,
  type ActiveRun,
  type ChatMessage,
  type FusionOutcome,
  type FusionRequest,
  type GenerateRequest,
  type GenerationEvent,
  type StepRecord,
  type WorkspaceProject,
  type WorkspaceVersion,
} from "@/lib/generation-types";
import { withBasePath } from "@/lib/base-path";
import { createId } from "@/lib/create-id";
import { extractHtml } from "@/lib/html-utils";
import {
  START_PLAN_KEY,
  composePlanReply,
  formatApprovedPlan,
  formatStartMessages,
  parsePlanDraft,
  type PlanDraft,
} from "@/lib/plan-draft";
import { saveWorkspaceVersion } from "@/lib/version-storage";
import { AccountMenu } from "@/components/auth/account-menu";
import { AgentStep } from "./agent-step";
import { RequirementCard } from "@/components/plan/requirement-card";
import type { FusionPicks } from "./fusion-panel";
import { LaneState, PreviewPanel } from "./preview-panel";
import { PublishDialog } from "./publish-dialog";
import { VersionHistory } from "./version-history";

const STORAGE_KEY = "forge-workspace-projects-v1";
const styles = ["极简", "活泼", "专业"];

const describeFusion = (fusion: FusionRequest) => {
  const borrowed = REVIEW_DIMENSIONS.filter((dimension) => fusion.picks[dimension] !== fusion.baseLane)
    .map((dimension) => `${DIMENSION_LABELS[dimension]}取第 ${fusion.picks[dimension]} 路`);
  return `融合各路优点：以第 ${fusion.baseLane} 路为底稿${borrowed.length ? `，${borrowed.join("，")}` : ""}。`;
};

const describeFusionOutcome = (outcome: FusionOutcome) =>
  outcome.improved
    ? `融合版审查 ${outcome.score} 分，高于最好的单路方案（第 ${outcome.baselineLane} 路，${outcome.baselineScore} 分），已推荐融合版。`
    : `融合版审查 ${outcome.score} 分，没有超过第 ${outcome.baselineLane} 路的 ${outcome.baselineScore} 分，仍推荐第 ${outcome.baselineLane} 路。`;

const restoreLanes = (project: WorkspaceProject): LaneState[] =>
  project.activeRun?.jobId
    ? project.lanes || []
    : (project.lanes || []).map((lane) =>
        lane.status === "waiting" || lane.status === "running" ? { ...lane, status: "stopped" } : lane,
      );

class JobLostError extends Error {
  constructor() {
    super("生成任务已失效（服务可能重启过），请重新发送需求。");
  }
}

const jobUrl = (jobId: string, from?: number) =>
  withBasePath(
    `/api/generate?job=${encodeURIComponent(jobId)}${from === undefined ? "" : `&from=${from}`}`,
  );

// Projects without a resumable job can't make further progress, so in-flight steps are closed out.
const settleSteps = (project: WorkspaceProject): WorkspaceProject =>
  project.activeRun?.jobId
    ? project
    : project.activeRun ||
        project.steps.some((step) => step.status === "running" || step.status === "waiting")
    ? {
        ...project,
        activeRun: undefined,
        steps: project.steps.map((step) =>
          step.status === "running" || step.status === "waiting"
            ? { ...step, status: "stopped", thinking: undefined, output: step.output || "生成已中断。" }
            : step,
        ),
      }
    : project;

const readProjects = (): WorkspaceProject[] => {
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    return stored ? (JSON.parse(stored) as WorkspaceProject[]) : [];
  } catch {
    localStorage.removeItem(STORAGE_KEY);
    return [];
  }
};

const mergeProject = (list: WorkspaceProject[], project: WorkspaceProject) =>
  [project, ...list.filter((item) => item.id !== project.id)].sort((a, b) => b.updatedAt - a.updatedAt);

const withoutEngineerOutput = (project: WorkspaceProject): WorkspaceProject => ({
  ...project,
  steps: project.steps.map((step) =>
    step.agent === "engineer" ? { ...step, output: "（代码已省略，见预览）" } : step,
  ),
});

const saveProjects = (list: WorkspaceProject[]) => {
  const attempts = [
    list,
    list.map((item, index) => (index === 0 ? item : withoutEngineerOutput(item))),
    list.map(withoutEngineerOutput),
  ];
  for (const attempt of attempts) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(attempt));
      return;
    } catch {
      // Browser storage is full; retry with the duplicated HTML stripped from engineer steps.
    }
  }
};

const createProject = (): WorkspaceProject => ({
  id: createId(),
  title: "未命名项目",
  messages: [],
  steps: [],
  html: "",
  updatedAt: Date.now(),
});

export function WorkspaceClient() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const [project, setProject] = useState<WorkspaceProject | null>(null);
  const [projects, setProjects] = useState<WorkspaceProject[]>([]);
  const [input, setInput] = useState("");
  const [fast, setFast] = useState(false);
  const [workflow, setWorkflow] = useState<"plan" | "agent">(() =>
    searchParams.get("mode") === "plan" ? "plan" : "agent",
  );
  const [planDraft, setPlanDraft] = useState<PlanDraft | null>(null);
  const [selections, setSelections] = useState<Record<string, string>>({});
  const [race, setRace] = useState<0 | 2 | 3>(() => {
    const value = Number(searchParams.get("race"));
    return value === 2 || value === 3 ? value : 0;
  });
  const [lanes, setLanes] = useState<LaneState[]>([]);
  const [recommended, setRecommended] = useState<number>();
  const [generating, setGenerating] = useState(false);
  const [publishOpen, setPublishOpen] = useState(false);
  const [versionRefresh, setVersionRefresh] = useState(0);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [mobileTab, setMobileTab] = useState<"chat" | "preview">("chat");
  const abortRef = useRef<AbortController | null>(null);
  const projectRef = useRef<WorkspaceProject | null>(null);
  const autoStarted = useRef(false);
  const hydrated = useRef(false);
  const pendingStartId = useRef<string | null>(null);
  const startedPlan = useRef(false);
  const jobRef = useRef<string | undefined>(undefined);
  const stopRequested = useRef(false);
  const pendingSave = useRef<WorkspaceProject | null>(null);
  const saveTimer = useRef<number | undefined>(undefined);

  const updateProject = useCallback((update: (value: WorkspaceProject) => WorkspaceProject) => {
    setProject((current) => {
      if (!current) return current;
      const next = update(current);
      projectRef.current = next;
      return next;
    });
  }, []);

  // Stops listening without cancelling the server job; reopening the project resumes it.
  const detach = useCallback(() => {
    abortRef.current?.abort();
    abortRef.current = null;
    jobRef.current = undefined;
    setGenerating(false);
  }, []);

  const abandonRun = useCallback(
    (previousHtml: string, message: string, status: "stopped" | "error", note: string) => {
      updateProject((value) => ({
        ...value,
        html: previousHtml,
        activeRun: undefined,
        steps: value.steps.map((step) =>
          step.status === "running" || step.status === "waiting"
            ? { ...step, status, thinking: undefined, output: step.output || note }
            : step,
        ),
        messages: [...value.messages, { role: "assistant", content: message }],
        updatedAt: Date.now(),
      }));
      setLanes((currentLanes) =>
        currentLanes.map((lane) => (lane.status === "done" ? lane : { ...lane, status })),
      );
    },
    [updateProject],
  );

  useEffect(() => {
    const id = searchParams.get("id");
    const requestedNew = searchParams.get("new") === "1";
    const starting = searchParams.get("start") === "1";
    const forceNew = requestedNew || (starting && id !== pendingStartId.current);
    if (
      starting &&
      !requestedNew &&
      pendingStartId.current &&
      projectRef.current?.id === pendingStartId.current &&
      id === pendingStartId.current
    ) {
      return;
    }
    if (hydrated.current && !forceNew && id === projectRef.current?.id) return;

    const list = readProjects();
    setProjects(list);
    const stored = list.find((item) => item.id === id);
    const selected = forceNew || !stored ? createProject() : settleSteps(stored);
    if (starting || requestedNew) {
      pendingStartId.current = selected.id;
      startedPlan.current = false;
    }

    detach();
    projectRef.current = selected;
    setProject(selected);
    setLanes(restoreLanes(selected));
    setRecommended(selected.recommendedLane);
    setHistoryOpen(false);
    setMobileTab(selected.lanes?.length || selected.html ? "preview" : "chat");
    autoStarted.current = false;
    const nextRace = Number(searchParams.get("race"));
    setRace(nextRace === 2 || nextRace === 3 ? nextRace : 0);
    setWorkflow(searchParams.get("mode") === "plan" ? "plan" : "agent");
    setPlanDraft(null);
    setSelections({});
    hydrated.current = true;

    if (forceNew || id !== selected.id) {
      const params = new URLSearchParams(searchParams.toString());
      params.delete("new");
      params.set("id", selected.id);
      router.replace(`/workspace?${params.toString()}`);
    }
  }, [detach, router, searchParams]);

  useEffect(() => {
    if (!project || !hydrated.current) return;
    pendingSave.current = project;
    if (saveTimer.current !== undefined) return;
    // Throttle rather than debounce: streaming updates arrive continuously and would postpone a debounced save forever.
    saveTimer.current = window.setTimeout(() => {
      saveTimer.current = undefined;
      const latest = pendingSave.current;
      pendingSave.current = null;
      if (!latest) return;
      setProjects((current) => {
        const next = mergeProject(current, latest);
        saveProjects(next);
        return next;
      });
    }, 250);
  }, [project]);

  useEffect(() => {
    const flush = () => {
      const latest = pendingSave.current;
      if (!latest) return;
      pendingSave.current = null;
      saveProjects(mergeProject(readProjects(), latest));
    };
    window.addEventListener("pagehide", flush);
    return () => {
      window.removeEventListener("pagehide", flush);
      flush();
    };
  }, []);

  useEffect(() => {
    updateProject((value) => {
      const unchanged =
        value.recommendedLane === recommended &&
        (value.lanes === lanes || (!value.lanes?.length && !lanes.length));
      if (unchanged) return value;
      return { ...value, lanes: lanes.length ? lanes : undefined, recommendedLane: recommended };
    });
  }, [lanes, recommended, updateProject]);

  const follow = useCallback(
    async (run: ActiveRun, request: (signal: AbortSignal) => Promise<Response>) => {
      const ctx: ActiveRun = { ...run };
      const projectId = projectRef.current?.id;
      const controller = new AbortController();
      abortRef.current = controller;
      stopRequested.current = false;
      jobRef.current = ctx.jobId;
      setGenerating(true);
      const engineerStreams = new Map<string, string>();
      for (const step of projectRef.current?.steps || []) {
        if (step.agent === "engineer" && step.status === "running") {
          engineerStreams.set(String(step.lane || 0), step.output);
        }
      }
      const previewTimers = new Map<string, ReturnType<typeof setTimeout>>();
      let latestHtml = projectRef.current?.html || "";
      let finished = false;
      const syncRun = () => {
        const snapshot = { ...ctx };
        updateProject((value) => ({ ...value, activeRun: snapshot }));
      };

      const applyPreview = (html: string, event: Partial<GenerationEvent>) => {
        if ("lane" in event && typeof event.lane === "number") {
          setLanes((currentLanes) =>
            currentLanes.map((lane) =>
              lane.lane === event.lane
                ? {
                    ...lane,
                    html,
                    model: "model" in event && event.model ? event.model : lane.model,
                    style: "style" in event && event.style ? event.style : lane.style,
                  }
                : lane,
            ),
          );
        } else {
          latestHtml = html;
          updateProject((value) => ({ ...value, html, updatedAt: Date.now() }));
        }
      };

      const handleEvent = (event: GenerationEvent) => {
        if (event.type === "stage_start") {
          const step: StepRecord = {
            id: createId(),
            agent: event.agent,
            lane: event.lane,
            model: event.model,
            style: event.style,
            status: "running",
            output: "",
          };
          updateProject((value) => ({ ...value, steps: [...value.steps, step] }));
          if (event.agent === "engineer") engineerStreams.delete(String(event.lane || 0));
          if (event.lane) {
            setLanes((currentLanes) =>
              currentLanes.map((lane) =>
                lane.lane === event.lane
                  ? {
                      ...lane,
                      model: event.model || lane.model,
                      style: event.style || lane.style,
                      status: event.agent === "engineer" ? "running" : lane.status,
                    }
                  : lane,
              ),
            );
          }
          return;
        }

        if (event.type === "token") {
          updateProject((value) => {
            const steps = [...value.steps];
            const index = steps.findLastIndex(
              (step) =>
                step.agent === event.agent &&
                step.lane === event.lane &&
                step.status === "running",
            );
            if (index >= 0) {
              const step = steps[index];
              steps[index] = event.reasoning
                ? { ...step, thinking: (step.thinking || "") + event.text }
                : { ...step, output: step.output + event.text };
            }
            return { ...value, steps };
          });
          if (event.agent === "engineer" && !event.reasoning) {
            const key = String(event.lane || 0);
            const output = (engineerStreams.get(key) || "") + event.text;
            engineerStreams.set(key, output);
            if (!previewTimers.has(key) && /```html|<!doctype/i.test(output)) {
              previewTimers.set(
                key,
                setTimeout(() => {
                  previewTimers.delete(key);
                  applyPreview(extractHtml(engineerStreams.get(key) || ""), event);
                }, 1000),
              );
            }
          }
          return;
        }

        if (event.type === "stage_end") {
          updateProject((value) => {
            const steps = [...value.steps];
            const index = steps.findLastIndex(
              (step) =>
                step.agent === event.agent &&
                step.lane === event.lane &&
                step.status === "running",
            );
            if (index >= 0) {
              steps[index] = { ...steps[index], status: "done", output: event.output, thinking: undefined };
            }
            return { ...value, steps };
          });
          if (ctx.planning && event.agent === "product") {
            ctx.planParts = [...ctx.planParts, event.output];
          }
          return;
        }

        if (event.type === "html") {
          applyPreview(event.html, event);
          if (event.lane) {
            setLanes((currentLanes) =>
              currentLanes.map((lane) =>
                lane.lane === event.lane ? { ...lane, html: event.html, status: "done" } : lane,
              ),
            );
          }
          return;
        }

        if (event.type === "review") {
          updateProject((value) => {
            const steps = [...value.steps];
            const index = steps.findLastIndex(
              (step) => step.agent === "reviewer" && step.lane === event.lane,
            );
            if (index >= 0) steps[index] = { ...steps[index], review: event.result };
            return { ...value, steps };
          });
          if (event.lane) {
            setLanes((currentLanes) =>
              currentLanes.map((lane) =>
                lane.lane === event.lane
                  ? { ...lane, score: event.result.score, review: event.result }
                  : lane,
              ),
            );
          }
          return;
        }

        if (event.type === "recommend") {
          setRecommended(event.lane);
          return;
        }

        if (event.type === "fusion") {
          ctx.fusionOutcome = event;
          return;
        }

        if (event.type === "repair_exhausted") {
          const target = event.lane ? `第 ${event.lane} 路方案` : "当前版本";
          ctx.repairWarnings = [
            ...ctx.repairWarnings,
            `${target}已达到 ${event.attempts} 轮自动修复上限，最终审查 ${event.result.score} 分，仍有 ${event.result.issues.length} 个问题。`,
          ];
          return;
        }

        if (event.type === "done") {
          finished = true;
          return;
        }

        if (event.type === "error") {
          ctx.failed = true;
          updateProject((value) => ({
            ...value,
            messages: [...value.messages, { role: "assistant", content: `生成失败：${event.message}` }],
          }));
        }
      };

      const consume = async (response: Response) => {
        if (response.status === 404) throw new JobLostError();
        if (!response.ok || !response.body) throw new Error(`请求失败 (${response.status})`);
        const reader = response.body.getReader();
        const decoder = new TextDecoder();
        let buffer = "";
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          const chunks = buffer.split("\n\n");
          buffer = chunks.pop() || "";
          for (const chunk of chunks) {
            const line = chunk.split("\n").find((item) => item.startsWith("data:"));
            if (!line) continue;
            const event = JSON.parse(line.slice(5).trim()) as GenerationEvent;
            if (event.type === "job") {
              ctx.jobId = event.id;
              jobRef.current = event.id;
            } else {
              handleEvent(event);
              // "done" stays unconsumed so a reload during wrap-up replays it and finishes the run.
              if (event.type !== "done") ctx.cursor += 1;
            }
            syncRun();
          }
        }
      };

      try {
        await consume(await request(controller.signal));
        for (let retry = 1; !finished && ctx.jobId && retry <= 3; retry += 1) {
          await new Promise((resolve) => setTimeout(resolve, 1000 * retry));
          if (controller.signal.aborted) throw new DOMException("Aborted", "AbortError");
          await consume(await fetch(jobUrl(ctx.jobId, ctx.cursor), { signal: controller.signal }));
        }
        if (!finished) throw new Error("与服务器的连接中断，生成未完成。");

        if (!ctx.race && !ctx.fusion && !ctx.failed && latestHtml && latestHtml !== ctx.previousHtml && projectId) {
          try {
            await saveWorkspaceVersion({ projectId, prompt: ctx.prompt, html: latestHtml });
            setVersionRefresh((value) => value + 1);
          } catch {
            // A storage failure should not invalidate a completed generation.
          }
        }
        if (abortRef.current !== controller) return;
        updateProject((value) => ({ ...value, activeRun: undefined }));
        if (!ctx.failed) {
          if (ctx.planning) {
            const draft = parsePlanDraft(ctx.planParts.join("\n\n"));
            setPlanDraft(draft);
            setSelections({});
            updateProject((value) => ({
              ...value,
              messages: [
                ...value.messages,
                {
                  role: "assistant",
                  content: draft.summary || "需求已经整理好。可以选择下面的选项，也可以继续补充。",
                },
              ],
              updatedAt: Date.now(),
            }));
          } else {
            const completionMessage = [
              ctx.repairWarnings.length
                ? `${ctx.repairWarnings.join("\n")}已保留最新生成结果，请继续提出修改或手动检查。`
                : ctx.fusionOutcome
                  ? ""
                  : "应用已生成并通过审查，可以继续提出修改。",
              ctx.fusionOutcome ? describeFusionOutcome(ctx.fusionOutcome) : "",
            ]
              .filter(Boolean)
              .join("\n");
            updateProject((value) => ({
              ...value,
              messages: [...value.messages, { role: "assistant", content: completionMessage }],
              updatedAt: Date.now(),
            }));
          }
        }
      } catch (error) {
        const aborted = error instanceof Error && error.name === "AbortError";
        // Switching projects or unmounting only detaches from the job; it keeps running and can be resumed.
        if (aborted && !stopRequested.current) return;
        if (aborted) {
          abandonRun(ctx.previousHtml, "已停止生成。", "stopped", "生成已停止。");
        } else if (error instanceof JobLostError) {
          abandonRun(ctx.previousHtml, error.message, "stopped", "生成任务已失效。");
        } else {
          const message = error instanceof Error ? error.message : "生成失败";
          abandonRun(ctx.previousHtml, message, "error", message);
        }
      } finally {
        previewTimers.forEach(clearTimeout);
        if (abortRef.current === controller) {
          abortRef.current = null;
          jobRef.current = undefined;
          setGenerating(false);
        }
      }
    },
    [abandonRun, updateProject],
  );

  const run = useCallback(
    async (
      prompt: string,
      selectedRace: 0 | 2 | 3,
      options?: { approvedPlan?: string; fusion?: FusionRequest },
    ) => {
      const current = projectRef.current;
      if (!current || generating || !prompt.trim()) return;

      const approvedPlan = options?.approvedPlan;
      const fusion = options?.fusion;
      const planning = workflow === "plan" && !approvedPlan && !fusion;
      const first = current.messages.length === 0;
      const activeRace = !current.html && !fast && !planning && !fusion ? selectedRace : 0;
      const userMessage = {
        role: "user" as const,
        content: fusion ? describeFusion(fusion) : prompt.trim(),
      };
      const history = approvedPlan ? current.messages : [...current.messages, userMessage];
      const activeRun: ActiveRun = {
        cursor: 0,
        prompt: prompt.trim(),
        planning,
        race: activeRace,
        fusion: Boolean(fusion),
        previousHtml: current.html,
        planParts: [],
        repairWarnings: [],
      };
      updateProject((value) => ({
        ...value,
        ...(approvedPlan
          ? {}
          : {
              title: first ? prompt.trim().slice(0, 20) : value.title,
              messages: [...value.messages, userMessage],
            }),
        activeRun,
        updatedAt: Date.now(),
      }));
      setPlanDraft(null);
      setSelections({});
      setRecommended(undefined);
      setMobileTab(planning ? "chat" : "preview");

      if (fusion) {
        setLanes((currentLanes) => [
          ...currentLanes.filter((lane) => lane.style !== FUSED_STYLE),
          {
            lane: Math.max(...fusion.sources.map((source) => source.lane)) + 1,
            model: "准备模型…",
            style: FUSED_STYLE,
            html: "",
            status: "waiting",
          },
        ]);
      } else if (activeRace) {
        setLanes(
          Array.from({ length: activeRace }, (_, index) => ({
            lane: index + 1,
            model: "准备模型…",
            style: styles[index],
            html: "",
            status: "waiting" as const,
          })),
        );
      } else {
        setLanes([]);
      }

      const body: GenerateRequest = {
        prompt: prompt.trim(),
        mode: approvedPlan ? "standard" : planning ? "plan" : fast ? "fast" : "standard",
        race: activeRace,
        currentHtml: first ? undefined : current.html || undefined,
        history,
        approvedPlan,
        fusion,
      };
      await follow(activeRun, (signal) =>
        fetch(withBasePath("/api/generate"), {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
          signal,
        }),
      );
    },
    [fast, follow, generating, updateProject, workflow],
  );

  useEffect(() => {
    const activeRun = project?.activeRun;
    if (!activeRun || abortRef.current) return;
    const { jobId } = activeRun;
    if (!jobId) return;
    const timer = setTimeout(() => {
      if (abortRef.current) return;
      void follow(activeRun, (signal) => fetch(jobUrl(jobId, activeRun.cursor), { signal }));
    }, 0);
    return () => clearTimeout(timer);
  }, [follow, project?.activeRun]);

  const stop = () => {
    stopRequested.current = true;
    if (jobRef.current) {
      void fetch(jobUrl(jobRef.current), { method: "DELETE" }).catch(() => undefined);
    }
    abortRef.current?.abort();
  };

  useEffect(() => {
    const prompt = searchParams.get("prompt");
    if (searchParams.get("mode") === "plan") return;
    if (!project || !prompt || autoStarted.current || project.messages.length) return;
    autoStarted.current = true;
    void run(prompt, race);
  }, [project, race, run, searchParams]);

  useEffect(() => {
    if (searchParams.get("start") !== "1" || !project || startedPlan.current) return;
    if (pendingStartId.current && project.id !== pendingStartId.current) return;
    const raw = sessionStorage.getItem(START_PLAN_KEY);
    const params = new URLSearchParams(searchParams.toString());
    params.delete("start");
    params.delete("new");
    params.set("id", project.id);
    router.replace(`/workspace?${params.toString()}`);
    if (!raw) return;
    startedPlan.current = true;
    sessionStorage.removeItem(START_PLAN_KEY);
    let payload: { prompt?: string; plan?: string; messages?: ChatMessage[] };
    try {
      payload = JSON.parse(raw) as { prompt?: string; plan?: string; messages?: ChatMessage[] };
    } catch {
      return;
    }
    const idea = payload.prompt?.trim();
    const plan = payload.plan?.trim();
    if (!idea || !plan) return;
    const current = projectRef.current;
    if (!current) return;
    const messages = (payload.messages || []).flatMap((message) =>
      message && (message.role === "user" || message.role === "assistant") && message.content?.trim()
        ? [{ role: message.role, content: message.content.trim() }]
        : [],
    );
    const next = {
      ...current,
      title: idea.slice(0, 20),
      messages: messages.length
        ? messages
        : [
            { role: "user" as const, content: idea },
            { role: "assistant" as const, content: plan },
          ],
      updatedAt: Date.now(),
    };
    projectRef.current = next;
    setProject(next);
    void run(idea, 0, { approvedPlan: plan });
  }, [project, router, run, searchParams]);

  const chooseOption = (id: string, option: string) => {
    setSelections((current) => ({ ...current, [id]: current[id] === option ? "" : option }));
  };

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (workflow === "plan" && planDraft) {
      const reply = composePlanReply(planDraft, selections, input);
      if (!reply.trim()) return;
      setInput("");
      setSelections({});
      void run(reply, 0);
      return;
    }
    const value = input;
    setInput("");
    void run(value, race);
  };

  const newProject = () => {
    detach();
    const next = createProject();
    projectRef.current = next;
    setProject(next);
    setLanes([]);
    setRecommended(undefined);
    setRace(0);
    setHistoryOpen(false);
    setMobileTab("chat");
    router.replace(`/workspace?id=${next.id}`);
  };

  const openProject = (picked: WorkspaceProject) => {
    detach();
    const selected = settleSteps(picked);
    projectRef.current = selected;
    setProject(selected);
    setLanes(restoreLanes(selected));
    setRecommended(selected.recommendedLane);
    setHistoryOpen(false);
    router.replace(`/workspace?id=${selected.id}`);
  };

  const deleteProject = (id: string) => {
    const next = projects.filter((item) => item.id !== id);
    saveProjects(next);
    setProjects(next);
    if (project?.id === id) newProject();
  };

  const chooseLane = (lane: LaneState) => {
    const current = projectRef.current;
    updateProject((value) => ({
      ...value,
      html: lane.html,
      raceArchive: { lanes, recommendedLane: recommended, chosenLane: lane.lane },
      updatedAt: Date.now(),
    }));
    setLanes([]);
    setRecommended(undefined);
    const lastPrompt = [...(current?.messages || [])]
      .reverse()
      .find((message) => message.role === "user")?.content;
    if (current && lane.html) {
      void saveWorkspaceVersion({
        projectId: current.id,
        prompt: lastPrompt || `选用${lane.style}方案`,
        html: lane.html,
      })
        .then(() => setVersionRefresh((value) => value + 1))
        .catch(() => undefined);
    }
  };

  const reopenRace = () => {
    const archive = projectRef.current?.raceArchive;
    if (!archive || generating) return;
    setLanes(archive.lanes);
    setRecommended(archive.recommendedLane);
  };

  const closeRace = () => {
    setLanes([]);
    setRecommended(undefined);
  };

  const fuseLanes = (baseLane: number, picks: FusionPicks) => {
    const idea = projectRef.current?.messages.find((message) => message.role === "user")?.content;
    const sources = lanes.flatMap((lane) =>
      lane.style !== FUSED_STYLE && lane.html && lane.review
        ? [{ lane: lane.lane, style: lane.style, html: lane.html, review: lane.review }]
        : [],
    );
    if (!idea || sources.length < 2) return;
    void run(idea, 0, { fusion: { baseLane, picks, sources } });
  };

  const restoreVersion = (version: WorkspaceVersion) => {
    updateProject((value) => ({
      ...value,
      html: version.html,
      messages: [
        ...value.messages,
        {
          role: "assistant",
          content: `已恢复到 ${new Date(version.createdAt).toLocaleString("zh-CN")} 的版本。`,
        },
      ],
      updatedAt: Date.now(),
    }));
    setLanes([]);
    setRecommended(undefined);
    setMobileTab("preview");
  };

  const publishCurrent = () => {
    if (!project?.html) return;
    setPublishOpen(true);
  };

  if (!project) {
    return <div className="grid min-h-screen place-items-center text-sm text-muted">加载工作台…</div>;
  }

  const firstGeneration = project.messages.length === 0;

  return (
    <main className="flex h-dvh min-h-[640px] flex-col overflow-hidden bg-background">
      <header className="relative z-20 flex h-16 shrink-0 items-center border-b border-border bg-surface px-3 sm:px-5">
        <Link href="/" className="mr-3 rounded-lg p-2 text-muted hover:bg-surface-muted" title="返回首页">
          <ArrowLeft size={19} />
        </Link>
        <div className="min-w-0 flex-1">
          <div className="text-sm font-bold">Forge · AI 应用工坊</div>
          <div className="truncate text-xs text-muted">{project.title}</div>
        </div>
        <Link href="/gallery" className="mr-2 rounded-lg border border-border p-2 text-muted hover:bg-surface-muted hover:text-foreground" title="应用广场">
          <Store size={15} />
        </Link>
        <button
          type="button"
          onClick={publishCurrent}
          disabled={!project.html || generating}
          className="mr-2 flex items-center gap-1.5 rounded-lg border border-border px-3 py-2 text-xs font-medium hover:bg-surface-muted disabled:cursor-not-allowed disabled:opacity-40"
          title={project.html ? "公开发布到应用广场" : "生成应用后即可发布"}
        >
          <Upload size={15} />
          <span className="hidden lg:inline">发布</span>
        </button>
        <div className="mr-2">
          <VersionHistory
            projectId={project.id}
            refreshToken={versionRefresh}
            onRestore={restoreVersion}
          />
        </div>
        <button type="button" onClick={newProject} className="mr-2 flex items-center gap-1.5 rounded-lg border border-border px-3 py-2 text-xs font-medium hover:bg-surface-muted">
          <Plus size={15} /> <span className="hidden sm:inline">新建项目</span>
        </button>
        <div className="relative">
          <button type="button" onClick={() => setHistoryOpen((value) => !value)} className="flex items-center gap-1.5 rounded-lg border border-border px-3 py-2 text-xs font-medium hover:bg-surface-muted">
            <History size={15} /> <span className="hidden sm:inline">历史项目</span> <ChevronDown size={13} />
          </button>
          {historyOpen ? (
            <div className="absolute right-0 top-11 w-72 overflow-hidden rounded-xl border border-border bg-surface p-2 shadow-xl">
              <div className="px-2 py-1.5 text-xs font-semibold text-muted">最近项目</div>
              <div className="max-h-72 overflow-auto">
                {projects.length ? projects.map((item) => (
                  <div key={item.id} className="group flex items-center rounded-lg hover:bg-surface-muted">
                    <button type="button" onClick={() => openProject(item)} className="min-w-0 flex-1 px-2 py-2 text-left">
                      <div className="truncate text-sm font-medium">{item.title}</div>
                      <div className="text-[11px] text-muted">{new Date(item.updatedAt).toLocaleString("zh-CN")}</div>
                    </button>
                    <button type="button" onClick={() => deleteProject(item.id)} className="mr-1 rounded p-1.5 text-muted hover:text-red-600 md:opacity-0 md:group-hover:opacity-100" title="删除">
                      <Trash2 size={14} />
                    </button>
                  </div>
                )) : <p className="px-2 py-5 text-center text-xs text-muted">暂无历史项目</p>}
              </div>
            </div>
          ) : null}
        </div>
        <div className="ml-2 hidden sm:block">
          <AccountMenu compact />
        </div>
      </header>

      <div className="flex shrink-0 border-b border-border bg-surface md:hidden">
        <button type="button" onClick={() => setMobileTab("chat")} className={`flex-1 py-2.5 text-sm font-medium ${mobileTab === "chat" ? "border-b-2 border-primary text-primary" : "text-muted"}`}>对话与协作</button>
        <button type="button" onClick={() => setMobileTab("preview")} className={`flex-1 py-2.5 text-sm font-medium ${mobileTab === "preview" ? "border-b-2 border-primary text-primary" : "text-muted"}`}>预览</button>
      </div>

      <div className="flex min-h-0 flex-1">
        <section className={`${mobileTab === "chat" ? "flex" : "hidden"} w-full min-w-0 flex-col border-r border-border bg-surface md:flex md:w-[390px] lg:w-[430px]`}>
          <div className="min-h-0 flex-1 space-y-4 overflow-auto p-4">
            {project.messages.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-border bg-surface-muted p-5 text-sm">
                <b>从一句话开始</b>
                <p className="mt-1 leading-6 text-muted">描述想做的应用。计划模式先和产品经理确认，确认后再改页面；Agent 模式会直接做。</p>
              </div>
            ) : null}
            {project.messages.map((message, index) => (
              <div key={`${index}-${message.content}`} className={`flex ${message.role === "user" ? "justify-end" : "justify-start"}`}>
                <div className={`max-w-[88%] whitespace-pre-wrap rounded-2xl px-4 py-2.5 text-sm leading-6 ${message.role === "user" ? "rounded-br-md bg-primary text-primary-foreground" : "rounded-bl-md bg-surface-muted text-foreground"}`}>
                  {message.content}
                </div>
              </div>
            ))}
            {workflow === "plan" && generating ? (
              <p className="text-sm leading-6 text-muted">产品经理正在整理可以确认的点…</p>
            ) : null}
            {workflow !== "plan" && project.steps.length ? (
              <div className="space-y-2">
                <div className="flex items-center gap-2 pt-1 text-xs font-semibold text-muted">
                  <MessageSquare size={14} /> Agent 协作记录
                </div>
                {project.steps.map((step) => <AgentStep key={step.id} step={step} />)}
              </div>
            ) : null}
            {workflow === "plan" && planDraft && !generating ? (
              <RequirementCard draft={planDraft} selections={selections} onSelect={chooseOption} />
            ) : null}
          </div>

          <form onSubmit={submit} className="shrink-0 border-t border-border p-3">
            {planDraft && !generating ? (
              <button
                type="button"
                onClick={() => {
                  const current = projectRef.current;
                  const idea = current?.messages.find((message) => message.role === "user")?.content;
                  if (!idea || !planDraft) return;
                  const plan = formatApprovedPlan(idea, planDraft, selections, input);
                  const transcript = formatStartMessages(current.messages, planDraft, selections, input);
                  setInput("");
                  setSelections({});
                  setPlanDraft(null);
                  setWorkflow("agent");
                  const next = { ...current, steps: [], messages: transcript };
                  projectRef.current = next;
                  setProject(next);
                  void run(idea, 0, { approvedPlan: plan });
                }}
                className="mb-2 w-full rounded-lg bg-foreground px-3 py-2 text-xs font-medium text-background"
              >
                {project.html ? "确认并修改" : "确认并开始"}
              </button>
            ) : null}
            <div className="mb-2 flex flex-wrap items-center gap-2 text-xs">
              <div className="flex rounded-full bg-surface-muted p-0.5">
                {(["plan", "agent"] as const).map((value) => (
                  <button
                    key={value}
                    type="button"
                    onClick={() => setWorkflow(value)}
                    disabled={generating}
                    className={`rounded-full px-2.5 py-1 ${workflow === value ? "bg-primary text-primary-foreground" : "text-muted"}`}
                  >
                    {value === "plan" ? "计划" : "Agent"}
                  </button>
                ))}
              </div>
              {firstGeneration ? (
                <>
                  <span className="text-muted">赛马模式</span>
                  {([0, 2, 3] as const).map((value) => (
                    <button key={value} type="button" onClick={() => setRace(value)} disabled={workflow === "plan"} className={`rounded-full px-2.5 py-1 disabled:opacity-40 ${race === value ? "bg-primary text-primary-foreground" : "bg-surface-muted text-muted"}`}>
                      {value === 0 ? "关闭" : `${value} 路`}
                    </button>
                  ))}
                </>
              ) : null}
            </div>
            <div className="rounded-xl border border-border bg-surface p-2 focus-within:border-ring focus-within:ring-2 focus-within:ring-ring/20">
              <textarea
                value={input}
                onChange={(event) => setInput(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Enter" && !event.shiftKey) {
                    event.preventDefault();
                    event.currentTarget.form?.requestSubmit();
                  }
                }}
                rows={3}
                placeholder={
                  workflow === "plan"
                    ? "补充一句，或点选上面的选项"
                    : firstGeneration
                      ? "描述你想创建的应用…"
                      : "继续描述要修改的内容…"
                }
                disabled={generating}
                className="w-full resize-none bg-transparent px-1 text-sm outline-none placeholder:text-muted/70 disabled:opacity-60"
              />
              <div className="flex items-center justify-between">
                <label className="flex cursor-pointer items-center gap-2 text-xs text-muted">
                  <input type="checkbox" checked={fast} onChange={(event) => setFast(event.target.checked)} disabled={generating || workflow === "plan"} className="accent-primary disabled:opacity-50" />
                  快速模式
                </label>
                {generating ? (
                  <button type="button" onClick={stop} className="flex items-center gap-1.5 rounded-lg bg-red-50 px-3 py-2 text-xs font-medium text-red-600">
                    <Square size={13} fill="currentColor" /> 停止
                  </button>
                ) : (
                  <button type="submit" disabled={!input.trim() && !(workflow === "plan" && planDraft && Object.values(selections).some(Boolean))} className="flex items-center gap-1.5 rounded-lg bg-primary px-3 py-2 text-xs font-medium text-primary-foreground hover:bg-primary-hover disabled:opacity-40">
                    <Send size={14} /> 发送
                  </button>
                )}
              </div>
            </div>
          </form>
        </section>

        <div className={`${mobileTab === "preview" ? "flex" : "hidden"} min-w-0 flex-1 md:flex`}>
          <PreviewPanel
            html={project.html}
            lanes={lanes}
            recommended={recommended}
            generating={generating}
            onSelectLane={chooseLane}
            onFuse={fuseLanes}
            chosenLane={project.raceArchive?.chosenLane}
            onReopenRace={project.raceArchive && !generating ? reopenRace : undefined}
            onCloseRace={project.html && !generating ? closeRace : undefined}
          />
        </div>
      </div>
      {publishOpen ? (
        <PublishDialog
          key={project.id}
          project={project}
          onClose={() => setPublishOpen(false)}
        />
      ) : null}
    </main>
  );
}
