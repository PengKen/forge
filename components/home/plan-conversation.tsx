"use client";

import { FormEvent, useState } from "react";
import { ArrowRight, LoaderCircle } from "lucide-react";
import type { ChatMessage } from "@/lib/generation-types";
import type { PlanDraft } from "@/lib/plan-draft";
import { RequirementCard } from "@/components/plan/requirement-card";

export function PlanConversation({
  messages,
  draft,
  selections,
  busy,
  error,
  onSelect,
  onReply,
  onConfirm,
  onReset,
}: {
  messages: ChatMessage[];
  draft: PlanDraft | null;
  selections: Record<string, string>;
  busy: boolean;
  error: string;
  onSelect: (id: string, option: string) => void;
  onReply: (text: string) => void;
  onConfirm: (text: string) => void;
  onReset: () => void;
}) {
  const [text, setText] = useState("");
  const chosen = Object.values(selections).some(Boolean);

  const reply = (event: FormEvent) => {
    event.preventDefault();
    const value = text;
    setText("");
    onReply(value);
  };

  return (
    <div className="mt-10 rounded-2xl border border-border bg-surface p-4 shadow-[0_24px_70px_-30px_rgba(15,23,42,0.35)] sm:p-5">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-sm font-semibold">先和产品经理确认需求</p>
          <p className="mt-1 text-xs leading-5 text-muted">确认之后才会进入工作台开始做。这里只定需求，不写页面。</p>
        </div>
        <button type="button" onClick={onReset} className="shrink-0 rounded-lg px-2 py-1 text-xs text-muted hover:bg-surface-muted">
          重新描述
        </button>
      </div>

      <div className="mt-4 space-y-3">
        {messages.map((message, index) => (
          <div key={`${index}-${message.content.slice(0, 24)}`} className={`flex ${message.role === "user" ? "justify-end" : "justify-start"}`}>
            <div className={`max-w-[90%] rounded-2xl px-4 py-2.5 text-sm leading-6 ${message.role === "user" ? "rounded-br-md bg-primary text-primary-foreground" : "rounded-bl-md bg-surface-muted"}`}>
              {message.content}
            </div>
          </div>
        ))}
        {busy ? (
          <p className="flex items-center gap-2 text-sm text-muted">
            <LoaderCircle className="size-4 animate-spin" />
            产品经理正在整理可以确认的点…
          </p>
        ) : null}
        {draft && !busy ? (
          <RequirementCard draft={draft} selections={selections} onSelect={onSelect} />
        ) : null}
        {error ? <p className="text-sm text-red-600">{error}</p> : null}
      </div>

      <form onSubmit={reply} className="mt-4 border-t border-border pt-3">
        <textarea
          value={text}
          onChange={(event) => setText(event.target.value)}
          rows={2}
          disabled={busy || !draft}
          placeholder="可以补充一句，也可以只点上面的选项"
          className="block w-full resize-none rounded-xl bg-surface px-3 py-2 text-sm leading-6 outline-none placeholder:text-muted/70 disabled:opacity-60"
        />
        <div className="mt-3 flex flex-col gap-2 sm:flex-row sm:justify-end">
          <button
            type="submit"
            disabled={busy || !draft || (!text.trim() && !chosen)}
            className="rounded-xl border border-border px-4 py-2 text-sm font-medium disabled:opacity-40"
          >
            告诉产品经理
          </button>
          <button
            type="button"
            disabled={busy || !draft}
            onClick={() => onConfirm(text)}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground disabled:opacity-40"
          >
            确认并开工
            <ArrowRight className="size-4" />
          </button>
        </div>
      </form>
    </div>
  );
}
