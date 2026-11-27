"use client";

import { useState } from "react";
import { Blocks, ChevronDown, ClipboardList, Code2, LoaderCircle, ShieldCheck } from "lucide-react";
import { agents } from "@/lib/data";
import { DIMENSION_LABELS, REVIEW_DIMENSIONS, type StepRecord } from "@/lib/generation-types";

const icons = { product: ClipboardList, architect: Blocks, engineer: Code2, reviewer: ShieldCheck };

export function AgentStep({ step }: { step: StepRecord }) {
  const [open, setOpen] = useState(step.status === "running");
  const agent = agents.find((item) => item.id === step.agent)!;
  const Icon = icons[step.agent];

  return (
    <div className="overflow-hidden rounded-xl border border-border bg-surface">
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        className="flex w-full items-center gap-3 p-3 text-left"
      >
        <span className={`grid size-8 shrink-0 place-items-center rounded-lg ${agent.color}`}>
          <Icon size={16} />
        </span>
        <span className="min-w-0 flex-1">
          <span className="flex items-center gap-2 text-sm font-semibold">
            {agent.role}
            {step.lane ? <span className="text-xs font-normal text-muted">第 {step.lane} 路</span> : null}
          </span>
          <span className="block truncate text-xs text-muted">
            {step.model ? `${step.model} · ${step.style}` : agent.name}
          </span>
        </span>
        <span className="flex items-center gap-2 text-xs text-muted">
          {step.status === "running" ? (
            <>
              <LoaderCircle className="animate-spin" size={14} /> 进行中
            </>
          ) : step.status === "done" ? (
            "完成"
          ) : step.status === "stopped" ? (
            "已停止"
          ) : step.status === "error" ? (
            "失败"
          ) : (
            "等待"
          )}
          <ChevronDown className={`transition ${open ? "rotate-180" : ""}`} size={15} />
        </span>
      </button>
      {open ? (
        <div className="border-t border-border px-4 py-3">
          {!step.output && step.thinking ? (
            <>
              <p className="mb-1 text-xs font-medium text-muted">
                思考中… 已推理 {step.thinking.length} 字
              </p>
              <pre className="max-h-48 overflow-auto whitespace-pre-wrap font-sans text-xs leading-6 text-muted/70 italic">
                {step.thinking.slice(-600)}
              </pre>
            </>
          ) : (
            <pre className="max-h-48 overflow-auto whitespace-pre-wrap font-sans text-xs leading-6 text-muted">
              {step.output || "等待输出…"}
            </pre>
          )}
          {step.review ? (
            <div className="mt-3 rounded-lg bg-surface-muted p-3 text-xs">
              <div className="mb-2 flex items-center justify-between">
                <b>审查结果</b>
                <b className="text-primary">{step.review.score} 分</b>
              </div>
              {step.review.dimensions ? (
                <div className="mb-2 flex flex-wrap gap-1.5">
                  {REVIEW_DIMENSIONS.map((dimension) =>
                    step.review?.dimensions?.[dimension] !== undefined ? (
                      <span key={dimension} className="rounded-md bg-surface px-2 py-0.5 tabular-nums">
                        {DIMENSION_LABELS[dimension]} {step.review.dimensions[dimension]}
                      </span>
                    ) : null,
                  )}
                </div>
              ) : null}
              <p className="text-muted">{step.review.summary}</p>
              {step.review.issues.length ? (
                <ul className="mt-2 list-disc space-y-1 pl-4 text-amber-700">
                  {step.review.issues.map((issue) => <li key={issue}>{issue}</li>)}
                </ul>
              ) : null}
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
