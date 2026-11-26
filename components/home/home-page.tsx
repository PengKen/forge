"use client";

import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { motion } from "framer-motion";
import {
  ArrowRight,
  Check,
  ChevronRight,
  GitCompareArrows,
  Hammer,
  Sparkles,
  Store,
} from "lucide-react";
import { agents, templates, type Template } from "@/lib/data";
import type { ChatMessage } from "@/lib/generation-types";
import {
  START_PLAN_KEY,
  composePlanReply,
  formatApprovedPlan,
  formatStartMessages,
  parsePlanDraft,
  type PlanDraft,
} from "@/lib/plan-draft";
import { streamGeneration } from "@/lib/stream-generation";
import { AccountMenu } from "@/components/auth/account-menu";
import { DataIcon } from "./icon-map";
import { PlanConversation } from "./plan-conversation";

const fadeUp = {
  hidden: { opacity: 0, y: 18 },
  visible: { opacity: 1, y: 0 },
};

type PlanSession = {
  prompt: string;
  messages: ChatMessage[];
  draft: PlanDraft | null;
  selections: Record<string, string>;
  busy: boolean;
  error: string;
};

export function HomePage() {
  const router = useRouter();
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const abortRef = useRef<AbortController | null>(null);
  const [prompt, setPrompt] = useState("");
  const [raceMode, setRaceMode] = useState(false);
  const [raceCount, setRaceCount] = useState<2 | 3>(2);
  const [workflow, setWorkflow] = useState<"plan" | "agent">("agent");
  const [session, setSession] = useState<PlanSession | null>(null);

  useEffect(() => () => abortRef.current?.abort(), []);

  const askProduct = async (history: ChatMessage[], idea: string) => {
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    let output = "";
    let failed = "";
    try {
      await streamGeneration(
        { prompt: idea, mode: "plan", history },
        (event) => {
          if (event.type === "stage_end" && event.agent === "product") output = event.output;
          if (event.type === "error") failed = event.message;
        },
        controller.signal,
      );
      if (failed) throw new Error(failed);
      if (!output) throw new Error("产品经理没有返回可确认的需求");
      const draft = parsePlanDraft(output);
      setSession((current) =>
        current && {
          ...current,
          busy: false,
          draft,
          selections: {},
          messages: [
            ...history,
            {
              role: "assistant",
              content: draft.summary || "需求已经整理好。可以选择下面的选项，也可以继续补充。",
            },
          ],
        },
      );
    } catch (error) {
      if (error instanceof Error && error.name === "AbortError") return;
      setSession((current) =>
        current && {
          ...current,
          busy: false,
          error: error instanceof Error ? error.message : "确认需求失败",
        },
      );
    }
  };

  const submit = () => {
    const value = prompt.trim();
    if (!value) {
      inputRef.current?.focus();
      return;
    }

    if (workflow === "plan") {
      const history: ChatMessage[] = [{ role: "user", content: value }];
      setSession({
        prompt: value,
        messages: history,
        draft: null,
        selections: {},
        busy: true,
        error: "",
      });
      void askProduct(history, value);
      return;
    }

    const race = !raceMode ? 0 : raceCount;
    router.push(
      `/workspace?prompt=${encodeURIComponent(value)}&race=${race}&mode=agent&new=1`,
    );
  };

  const replyToProduct = (text: string) => {
    if (!session?.draft) return;
    const reply = composePlanReply(session.draft, session.selections, text);
    if (!reply.trim()) return;
    const history: ChatMessage[] = [...session.messages, { role: "user", content: reply }];
    setSession({ ...session, messages: history, draft: null, selections: {}, busy: true, error: "" });
    void askProduct(history, session.prompt);
  };

  const confirmPlan = (text: string) => {
    if (!session?.draft) return;
    const plan = formatApprovedPlan(session.prompt, session.draft, session.selections, text);
    const messages = formatStartMessages(session.messages, session.draft, session.selections, text);
    sessionStorage.setItem(
      START_PLAN_KEY,
      JSON.stringify({ prompt: session.prompt, plan, messages }),
    );
    router.push("/workspace?new=1&start=1");
  };

  const resetPlan = () => {
    abortRef.current?.abort();
    setSession(null);
  };

  const chooseOption = (id: string, option: string) => {
    setSession((current) =>
      current && {
        ...current,
        selections: {
          ...current.selections,
          [id]: current.selections[id] === option ? "" : option,
        },
      },
    );
  };

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    submit();
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (
      event.key === "Enter" &&
      !event.shiftKey &&
      !event.nativeEvent.isComposing
    ) {
      event.preventDefault();
      submit();
    }
  };

  const fillFromTemplate = (template: Template) => {
    setPrompt(template.prompt);
    requestAnimationFrame(() => {
      const input = inputRef.current;
      if (!input) return;
      const form = input.closest("form");
      const target = form ?? input;
      const top = target.getBoundingClientRect().top + window.scrollY - 12;
      window.scrollTo({ top: Math.max(0, top), behavior: "smooth" });
      input.focus({ preventScroll: true });
      const end = template.prompt.length;
      input.setSelectionRange(end, end);
    });
  };

  return (
    <div className="min-h-screen overflow-hidden bg-background text-foreground">
      <header className="relative z-20 border-b border-border/80 bg-background/90 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-5 sm:px-8">
          <Link
            href="/"
            className="flex items-center gap-2.5 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <span className="grid size-9 place-items-center rounded-xl bg-primary text-primary-foreground shadow-sm shadow-primary/20">
              <Hammer className="size-4.5" aria-hidden="true" />
            </span>
            <span className="text-sm font-semibold tracking-tight sm:text-base">
              Forge <span className="font-normal text-muted">· AI 应用工坊</span>
            </span>
          </Link>
          <nav className="flex items-center gap-1">
            <Link
              href="/gallery"
              className="flex items-center gap-1.5 rounded-lg px-2 py-1.5 text-sm font-medium text-muted transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <Store className="size-4" /> 应用广场
            </Link>
            <Link
              href="/workspace"
              className="group hidden items-center gap-1 rounded-lg px-2 py-1.5 text-sm font-medium text-muted transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:flex"
            >
              我的项目
              <ChevronRight
                className="size-4 transition-transform group-hover:translate-x-0.5"
                aria-hidden="true"
              />
            </Link>
            <AccountMenu compact />
          </nav>
        </div>
      </header>

      <main>
        <section className="relative px-5 pb-20 pt-20 sm:px-8 sm:pb-24 sm:pt-28">
          <div
            className="pointer-events-none absolute inset-x-0 top-0 -z-0 h-[34rem] opacity-70"
            style={{
              background:
                "radial-gradient(circle at 50% 10%, rgba(79, 70, 229, 0.12), transparent 48%)",
            }}
          />
          <motion.div
            initial="hidden"
            animate="visible"
            transition={{ staggerChildren: 0.1 }}
            className="relative z-10 mx-auto max-w-3xl"
          >
            <motion.div
              variants={fadeUp}
              transition={{ duration: 0.45 }}
              className="text-center"
            >
              <div className="mx-auto mb-5 flex w-fit items-center gap-2 rounded-full border border-primary/15 bg-primary/5 px-3 py-1.5 text-xs font-medium text-primary">
                <Sparkles className="size-3.5" aria-hidden="true" />
                四位 AI 伙伴，协作完成你的想法
              </div>
              <h1 className="text-balance text-4xl font-semibold tracking-[-0.035em] sm:text-5xl lg:text-6xl">
                描述想法，剩下的交给
                <span className="text-primary"> AI 团队</span>
              </h1>
              <p className="mx-auto mt-5 max-w-2xl text-pretty text-base leading-7 text-muted sm:text-lg">
                从需求拆解到代码交付，多位 Agent 接力协作。你可以实时预览，
                也可以随时提出下一轮修改。
              </p>
            </motion.div>

            {session ? (
              <PlanConversation
                messages={session.messages}
                draft={session.draft}
                selections={session.selections}
                busy={session.busy}
                error={session.error}
                onSelect={chooseOption}
                onReply={replyToProduct}
                onConfirm={confirmPlan}
                onReset={resetPlan}
              />
            ) : (
            <motion.form
              variants={fadeUp}
              transition={{ duration: 0.5 }}
              onSubmit={handleSubmit}
              className="mt-10 rounded-2xl border border-border bg-surface p-2 shadow-[0_24px_70px_-30px_rgba(15,23,42,0.35)]"
            >
              <label htmlFor="app-prompt" className="sr-only">
                描述你想创建的应用
              </label>
              <textarea
                ref={inputRef}
                id="app-prompt"
                rows={5}
                value={prompt}
                onChange={(event) => setPrompt(event.target.value)}
                onKeyDown={handleKeyDown}
                placeholder="例如：创建一个旅行计划工具，可以按天安排行程、记录预算，并在地图上查看地点……"
                className="block min-h-36 w-full resize-none rounded-xl bg-surface px-4 py-4 text-base leading-7 outline-none placeholder:text-muted/65 focus-visible:ring-2 focus-visible:ring-ring/50 sm:px-5"
              />

              <div className="flex flex-col gap-3 border-t border-border px-2 pb-1 pt-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex flex-wrap items-center gap-2">
                  <div className="flex rounded-lg bg-surface-muted p-0.5" aria-label="生成方式">
                    {(["plan", "agent"] as const).map((value) => (
                      <button
                        key={value}
                        type="button"
                        aria-pressed={workflow === value}
                        onClick={() => setWorkflow(value)}
                        className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
                          workflow === value
                            ? "bg-surface text-foreground shadow-sm"
                            : "text-muted hover:text-foreground"
                        }`}
                      >
                        {value === "plan" ? "计划" : "Agent"}
                      </button>
                    ))}
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={raceMode}
                    onClick={() => setRaceMode((enabled) => !enabled)}
                    disabled={workflow === "plan"}
                    className="flex items-center gap-2 rounded-lg px-2 py-1.5 text-sm font-medium transition-colors hover:bg-surface-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    <span
                      className={`relative h-5 w-9 rounded-full transition-colors ${
                        raceMode ? "bg-primary" : "bg-border"
                      }`}
                    >
                      <span
                        className={`absolute top-0.5 grid size-4 place-items-center rounded-full bg-white shadow-sm transition-transform ${
                          raceMode ? "translate-x-4.5" : "translate-x-0.5"
                        }`}
                      >
                        {raceMode && <Check className="size-2.5 text-primary" />}
                      </span>
                    </span>
                    <GitCompareArrows
                      className="size-4 text-muted"
                      aria-hidden="true"
                    />
                    赛马模式
                  </button>

                  {raceMode && (
                    <motion.div
                      initial={{ opacity: 0, x: -8 }}
                      animate={{ opacity: 1, x: 0 }}
                      className="flex rounded-lg bg-surface-muted p-0.5"
                      aria-label="选择并行版本数量"
                    >
                      {([2, 3] as const).map((count) => (
                        <button
                          key={count}
                          type="button"
                          aria-pressed={raceCount === count}
                          onClick={() => setRaceCount(count)}
                          className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
                            raceCount === count
                              ? "bg-surface text-foreground shadow-sm"
                              : "text-muted hover:text-foreground"
                          }`}
                        >
                          {count} 路
                        </button>
                      ))}
                    </motion.div>
                  )}
                </div>

                <button
                  type="submit"
                  className="group flex h-11 items-center justify-center gap-2 rounded-xl bg-primary px-5 text-sm font-semibold text-primary-foreground shadow-sm transition-all hover:bg-primary-hover hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-surface"
                >
                  {workflow === "plan" ? "先确认需求" : "开始生成"}
                  <ArrowRight
                    className="size-4 transition-transform group-hover:translate-x-0.5"
                    aria-hidden="true"
                  />
                </button>
              </div>
            </motion.form>
            )}
            <motion.p
              variants={fadeUp}
              transition={{ duration: 0.45 }}
              className="mt-3 text-center text-xs text-muted"
            >
              {workflow === "plan"
                ? "计划模式会先留在这里，和产品经理把需求定下来，确认后再进入工作台。"
                : "Enter 提交 · Shift + Enter 换行"}
            </motion.p>
          </motion.div>
        </section>

        <section className="px-5 pb-20 sm:px-8 sm:pb-24">
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.4 }}
            className="mx-auto flex max-w-6xl flex-col gap-5 overflow-hidden rounded-3xl border border-primary/15 bg-primary/[0.045] p-6 sm:flex-row sm:items-center sm:p-8"
          >
            <div className="grid size-12 shrink-0 place-items-center rounded-2xl bg-primary text-primary-foreground">
              <Store className="size-5" />
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-xs font-semibold uppercase tracking-widest text-primary">
                应用广场
              </p>
              <h2 className="mt-1 text-xl font-semibold tracking-tight">
                先体验，再创造自己的版本
              </h2>
              <p className="mt-2 text-sm leading-6 text-muted">
                浏览 AI 生成的互动 Demo，查看代码，并一键复制到工作台继续修改。
              </p>
            </div>
            <Link
              href="/gallery"
              className="group flex w-fit shrink-0 items-center gap-2 rounded-xl bg-foreground px-5 py-3 text-sm font-medium text-background"
            >
              逛逛应用广场
              <ArrowRight className="size-4 transition-transform group-hover:translate-x-0.5" />
            </Link>
          </motion.div>
        </section>

        <section className="border-y border-border bg-surface px-5 py-20 sm:px-8 sm:py-24">
          <div className="mx-auto max-w-6xl">
            <SectionHeading
              eyebrow="从这里开始"
              title="试试一个现成的灵感"
              description="选择模板后仍可自由调整，让第一次描述更轻松。"
            />
            <motion.div
              initial="hidden"
              whileInView="visible"
              viewport={{ once: true, amount: 0.2 }}
              transition={{ staggerChildren: 0.06 }}
              className="mt-10 grid gap-3 sm:grid-cols-2 lg:grid-cols-3"
            >
              {templates.map((template) => (
                <motion.button
                  variants={fadeUp}
                  transition={{ duration: 0.35 }}
                  type="button"
                  key={template.title}
                  onClick={() => fillFromTemplate(template)}
                  className="group flex min-h-36 flex-col items-start rounded-2xl border border-border bg-background p-5 text-left transition-all hover:-translate-y-0.5 hover:border-primary/30 hover:bg-primary/[0.025] hover:shadow-lg hover:shadow-slate-200/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <div className="mb-5 grid size-10 place-items-center rounded-xl border border-border bg-surface text-primary transition-colors group-hover:border-primary/20 group-hover:bg-primary/5">
                    <DataIcon name={template.icon} className="size-4.5" />
                  </div>
                  <div className="flex w-full items-center justify-between gap-3">
                    <h3 className="font-semibold tracking-tight">
                      {template.title}
                    </h3>
                    <ArrowRight className="size-4 -translate-x-1 text-muted opacity-0 transition-all group-hover:translate-x-0 group-hover:opacity-100" />
                  </div>
                  <p className="mt-1.5 text-sm leading-6 text-muted">
                    {template.description}
                  </p>
                </motion.button>
              ))}
            </motion.div>
          </div>
        </section>

        <section className="px-5 py-20 sm:px-8 sm:py-28">
          <div className="mx-auto max-w-6xl">
            <SectionHeading
              eyebrow="协作流程"
              title="不是一个助手，是一支小队"
              description="每个角色专注一个环节，前一步的成果会成为下一位伙伴的上下文。"
            />

            <motion.div
              initial="hidden"
              whileInView="visible"
              viewport={{ once: true, amount: 0.15 }}
              transition={{ staggerChildren: 0.1 }}
              className="relative mt-12 grid gap-4 md:grid-cols-4"
            >
              <div className="absolute left-[12.5%] right-[12.5%] top-7 hidden h-px bg-border md:block" />
              {agents.map((agent, index) => (
                <motion.article
                  key={agent.id}
                  variants={fadeUp}
                  transition={{ duration: 0.4 }}
                  className="relative rounded-2xl border border-border bg-surface p-5 shadow-sm"
                >
                  <div className="mb-5 flex items-center justify-between">
                    <div
                      className={`relative z-10 grid size-11 place-items-center rounded-xl ${agent.color}`}
                    >
                      <DataIcon name={agent.icon} className="size-5" />
                    </div>
                    <span className="font-mono text-xs text-muted">
                      0{index + 1}
                    </span>
                  </div>
                  <div className="flex items-baseline gap-2">
                    <h3 className="font-semibold tracking-tight">{agent.name}</h3>
                    <span className="text-xs text-muted">{agent.role}</span>
                  </div>
                  <p className="mt-3 text-sm leading-6 text-muted">
                    {agent.description}
                  </p>
                  {index < agents.length - 1 && (
                    <ArrowRight className="absolute -bottom-3 left-1/2 z-10 size-5 -translate-x-1/2 rounded-full border border-border bg-background p-1 text-muted md:-right-3 md:bottom-auto md:left-auto md:top-6 md:translate-x-0" />
                  )}
                </motion.article>
              ))}
            </motion.div>

            <motion.div
              initial={{ opacity: 0, y: 16 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.4 }}
              transition={{ duration: 0.45, delay: 0.15 }}
              className="mt-5 flex flex-col gap-4 rounded-2xl border border-primary/15 bg-primary/[0.045] p-5 sm:flex-row sm:items-center sm:p-6"
            >
              <div className="grid size-11 shrink-0 place-items-center rounded-xl bg-primary text-primary-foreground">
                <GitCompareArrows className="size-5" aria-hidden="true" />
              </div>
              <div className="flex-1">
                <h3 className="font-semibold tracking-tight">想多看几个方案？</h3>
                <p className="mt-1 text-sm leading-6 text-muted">
                  开启赛马模式，2 或 3 位工程师会基于同一需求并行实现，
                  你可以预览并挑选最满意的版本继续打磨。
                </p>
              </div>
              <span className="w-fit shrink-0 rounded-full border border-primary/15 bg-surface px-3 py-1.5 text-xs font-medium text-primary">
                并行创造，自由选择
              </span>
            </motion.div>
          </div>
        </section>
      </main>

      <footer className="border-t border-border px-5 py-7 sm:px-8">
        <div className="mx-auto flex max-w-6xl flex-col gap-2 text-sm text-muted sm:flex-row sm:items-center sm:justify-between">
          <p>Forge · AI 应用工坊</p>
          <p>把想法变成可以使用的作品。</p>
        </div>
      </footer>
    </div>
  );
}

function SectionHeading({
  eyebrow,
  title,
  description,
}: {
  eyebrow: string;
  title: string;
  description: string;
}) {
  return (
    <div className="max-w-2xl">
      <p className="text-sm font-semibold text-primary">{eyebrow}</p>
      <h2 className="mt-2 text-3xl font-semibold tracking-[-0.025em] sm:text-4xl">
        {title}
      </h2>
      <p className="mt-3 text-base leading-7 text-muted">{description}</p>
    </div>
  );
}
