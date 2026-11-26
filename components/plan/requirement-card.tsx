"use client";

import type { PlanDraft } from "@/lib/plan-draft";

export function RequirementCard({
  draft,
  selections,
  onSelect,
}: {
  draft: PlanDraft;
  selections: Record<string, string>;
  onSelect: (id: string, option: string) => void;
}) {
  if (!draft.choices.length && !draft.note) return null;

  return (
    <div className="rounded-2xl border border-border bg-surface p-3 text-sm">
      {draft.choices.map((choice) => (
        <fieldset key={choice.id} className="mt-3 first:mt-0">
          <legend className="mb-2 font-medium">{choice.question}</legend>
          <div className="flex flex-wrap gap-2">
            {choice.options.map((option) => {
              const selected = selections[choice.id] === option;
              return (
                <button
                  key={option}
                  type="button"
                  aria-pressed={selected}
                  onClick={() => onSelect(choice.id, option)}
                  className={`rounded-full border px-3 py-1.5 text-xs ${
                    selected
                      ? "border-primary bg-primary text-primary-foreground"
                      : "border-border bg-surface-muted text-foreground hover:border-primary/40"
                  }`}
                >
                  {option}
                </button>
              );
            })}
          </div>
        </fieldset>
      ))}
      {draft.note ? <p className="mt-3 text-xs leading-5 text-muted">{draft.note}</p> : null}
    </div>
  );
}
