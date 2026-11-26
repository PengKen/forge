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
import type {
  ChatMessage,
  GenerateRequest,
  GenerationEvent,
  StepRecord,
  WorkspaceProject,
  WorkspaceVersion,
} from "@/lib/generation-types";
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
import { LaneState, PreviewPanel } from "./preview-panel";
import { PublishDialog } from "./publish-dialog";
import { VersionHistory } from "./version-history";

const STORAGE_KEY = "forge-workspace-projects-v1";
const styles = ["极简", "活泼", "专业"];

const createProject = (): WorkspaceProject => ({
  id: crypto.randomUUID(),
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

  const updateProject = useCallback((update: (value: WorkspaceProject) => WorkspaceProject) => {
    setProject((current) => {
      if (!current) return current;
      const next = update(current);
      projectRef.current = next;
      return next;
    });
  }, []);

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

    const stored = localStorage.getItem(STORAGE_KEY);
    let list: WorkspaceProject[] = [];
    try {
      list = stored ? (JSON.parse(stored) as WorkspaceProject[]) : [];
    } catch {
      localStorage.removeItem(STORAGE_KEY);
    }
    setProjects(list);
    const selected = forceNew
      ? createProject()
      : list.find((item) => item.id === id) || createProject();
    if (starting || requestedNew) {
      pendingStartId.current = selected.id;
      startedPlan.current = false;
    }

    abortRef.current?.abort();
    projectRef.current = selected;
    setProject(selected);
    setLanes([]);
    setRecommended(undefined);
    setHistoryOpen(false);
    setMobileTab("chat");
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
  }, [router, searchParams]);

  useEffect(() => {
    if (!project || !hydrated.current) return;
    const timer = setTimeout(() => {
      setProjects((current) => {
        const next = [project, ...current.filter((item) => item.id !== project.id)].sort(
          (a, b) => b.updatedAt - a.updatedAt,
        );
        localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
        return next;
      });
    }, 250);
    return () => clearTimeout(timer);
  }, [project]);

  const run = useCallback(
    async (
      prompt: string,
      selectedRace: 0 | 2 | 3,
      options?: { approvedPlan?: string },
    ) => {
      const current = projectRef.current;
      if (!current || generating || !prompt.trim()) return;

      const approvedPlan = options?.approvedPlan;
      const planning = workflow === "plan" && !approvedPlan;
      const previousHtml = current.html;
      const first = current.messages.length === 0;
      const activeRace = !current.html && !fast && !planning ? selectedRace : 0;
      const userMessage = { role: "user" as const, content: prompt.trim() };
      const history = approvedPlan ? current.messages : [...current.messages, userMessage];
      if (!approvedPlan) {
        updateProject((value) => ({
          ...value,
          title: first ? prompt.trim().slice(0, 20) : value.title,
          messages: [...value.messages, userMessage],
          updatedAt: Date.now(),
        }));
      }
      setGenerating(true);
      setPlanDraft(null);
      setSelections({});
      setRecommended(undefined);
      setMobileTab(planning ? "chat" : "preview");

      if (activeRace) {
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

      const controller = new AbortController();
      abortRef.current = controller;
      const engineerStreams = new Map<string, string>();
      const previewTimers = new Map<string, ReturnType<typeof setTimeout>>();
      let latestHtml = previousHtml;
      let generationError = false;
      const planParts: string[] = [];
      const repairWarnings: string[] = [];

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
            id: crypto.randomUUID(),
            agent: event.agent,
            lane: event.lane,
            model: event.model,
            style: event.style,
            status: "running",
            output: "",
          };
          updateProject((value) => ({ ...value, steps: [...value.steps, step] }));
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
            if (index >= 0) steps[index] = { ...steps[index], output: steps[index].output + event.text };
            return { ...value, steps };
          });
          if (event.agent === "engineer") {
            const key = String(event.lane || 0);
            const output = (engineerStreams.get(key) || "") + event.text;
            engineerStreams.set(key, output);
            if (!previewTimers.has(key) && /```html|<!doctype/i.test(output)) {
              previewTimers.set(
                key,
                setTimeout(() => {
                  previewTimers.delete(key);
                  applyPreview(extractHtml(engineerStreams.get(key) || ""), event);
                }, 300),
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
            if (index >= 0) steps[index] = { ...steps[index], status: "done", output: event.output };
            return { ...value, steps };
          });
          if (planning && event.agent === "product") {
            planParts.push(event.output);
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
                lane.lane === event.lane ? { ...lane, score: event.result.score } : lane,
              ),
            );
          }
          return;
        }

        if (event.type === "recommend") {
          setRecommended(event.lane);
          return;
        }

        if (event.type === "repair_exhausted") {
          const target = event.lane ? `第 ${event.lane} 路方案` : "当前版本";
          repairWarnings.push(
            `${target}已达到 ${event.attempts} 轮自动修复上限，最终审查 ${event.result.score} 分，仍有 ${event.result.issues.length} 个问题。`,
          );
          return;
        }

        if (event.type === "error") {
          generationError = true;
          updateProject((value) => ({
            ...value,
            messages: [...value.messages, { role: "assistant", content: `生成失败：${event.message}` }],
          }));
        }
      };

      try {
        const body: GenerateRequest = {
          prompt: prompt.trim(),
          mode: approvedPlan ? "standard" : planning ? "plan" : fast ? "fast" : "standard",
          race: activeRace,
          currentHtml: first ? undefined : current.html || undefined,
          history,
          approvedPlan,
        };
        const response = await fetch("/atoms/api/generate", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
          signal: controller.signal,
        });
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
            if (line) handleEvent(JSON.parse(line.slice(5).trim()) as GenerationEvent);
          }
        }
        if (!activeRace && !generationError && latestHtml) {
          try {
            await saveWorkspaceVersion({
              projectId: current.id,
              prompt: prompt.trim(),
              html: latestHtml,
            });
            setVersionRefresh((value) => value + 1);
          } catch {
            // A storage failure should not invalidate a completed generation.
          }
        }
        if (!generationError) {
          if (planning) {
            const draft = parsePlanDraft(planParts.join("\n\n"));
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
            const completionMessage = repairWarnings.length
              ? `${repairWarnings.join("\n")}已保留最新生成结果，请继续提出修改或手动检查。`
              : "应用已生成并通过审查，可以继续提出修改。";
            updateProject((value) => ({
              ...value,
              messages: [...value.messages, { role: "assistant", content: completionMessage }],
              updatedAt: Date.now(),
            }));
          }
        }
      } catch (error) {
        if (error instanceof Error && error.name === "AbortError") {
          updateProject((value) => ({
            ...value,
            html: previousHtml,
            steps: value.steps.map((step) =>
              step.status === "running"
                ? { ...step, status: "stopped", output: step.output || "生成已停止。" }
                : step,
            ),
            messages: [...value.messages, { role: "assistant", content: "已停止生成。" }],
            updatedAt: Date.now(),
          }));
          setLanes((currentLanes) =>
            currentLanes.map((lane) =>
              lane.status === "done" ? lane : { ...lane, status: "stopped" },
            ),
          );
        } else {
          const message = error instanceof Error ? error.message : "生成失败";
          updateProject((value) => ({
            ...value,
            html: previousHtml,
            steps: value.steps.map((step) =>
              step.status === "running"
                ? { ...step, status: "error", output: step.output || message }
                : step,
            ),
            messages: [
              ...value.messages,
              { role: "assistant", content: message },
            ],
            updatedAt: Date.now(),
          }));
          setLanes((currentLanes) =>
            currentLanes.map((lane) =>
              lane.status === "done" ? lane : { ...lane, status: "error" },
            ),
          );
        }
      } finally {
        previewTimers.forEach(clearTimeout);
        setGenerating(false);
        abortRef.current = null;
      }
    },
    [fast, generating, updateProject, workflow],
  );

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
    abortRef.current?.abort();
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

  const openProject = (selected: WorkspaceProject) => {
    abortRef.current?.abort();
    projectRef.current = selected;
    setProject(selected);
    setLanes([]);
    setRecommended(undefined);
    setHistoryOpen(false);
    router.replace(`/workspace?id=${selected.id}`);
  };

  const deleteProject = (id: string) => {
    const next = projects.filter((item) => item.id !== id);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    setProjects(next);
    if (project?.id === id) newProject();
  };

  const chooseLane = (lane: LaneState) => {
    const current = projectRef.current;
    updateProject((value) => ({ ...value, html: lane.html, updatedAt: Date.now() }));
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
                  <button type="button" onClick={() => abortRef.current?.abort()} className="flex items-center gap-1.5 rounded-lg bg-red-50 px-3 py-2 text-xs font-medium text-red-600">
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
