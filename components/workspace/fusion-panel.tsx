"use client";

import { useState } from "react";
import { Combine } from "lucide-react";
import {
  DIMENSION_LABELS,
  REVIEW_DIMENSIONS,
  type ReviewDimension,
} from "@/lib/generation-types";
import type { LaneState } from "./preview-panel";

export type FusionPicks = Partial<Record<ReviewDimension, number>>;

type Props = {
  lanes: LaneState[];
  disabled: boolean;
  onFuse: (baseLane: number, picks: FusionPicks) => void;
};

const dimensionScore = (lane: LaneState, dimension: ReviewDimension) =>
  lane.review?.dimensions?.[dimension] ?? lane.review?.score ?? 0;

const bestLane = (lanes: LaneState[], score: (lane: LaneState) => number) =>
  lanes.reduce((best, lane) =>
    score(lane) > score(best) ||
    (score(lane) === score(best) && (lane.score ?? 0) > (best.score ?? 0))
      ? lane
      : best,
  ).lane;

export const canFuse = (lanes: LaneState[]) =>
  lanes.length > 1 && lanes.every((lane) => lane.status === "done" && lane.html && lane.review);

export function FusionPanel({ lanes, disabled, onFuse }: Props) {
  const [picks, setPicks] = useState<FusionPicks>(() =>
    Object.fromEntries(
      REVIEW_DIMENSIONS.map((dimension) => [
        dimension,
        bestLane(lanes, (lane) => dimensionScore(lane, dimension)),
      ]),
    ),
  );
  const baseLane = bestLane(lanes, (lane) => lane.score ?? 0);
  const borrowed = REVIEW_DIMENSIONS.filter((dimension) => picks[dimension] !== baseLane);
  const missingDimensions = lanes.filter((lane) => !lane.review?.dimensions).map((lane) => lane.lane);

  return (
    <div className="shrink-0 rounded-xl border border-border bg-surface p-3">
      <div className="mb-2 flex flex-wrap items-center gap-2">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5 text-sm font-semibold">
            <Combine size={15} className="text-primary" /> 赛马融合
          </div>
          <p className="text-xs text-muted">
            以总分最高的第 {baseLane} 路为底稿，每个维度点选要吸收的方案。
            {borrowed.length
              ? `将从其他方案吸收 ${borrowed.map((dimension) => DIMENSION_LABELS[dimension]).join("、")}。`
              : "当前所有维度都选了底稿，融合只会修复底稿的问题。"}
          </p>
          {missingDimensions.length ? (
            <p className="text-xs text-amber-700">
              第 {missingDimensions.join("、")} 路的审查没有返回维度分，表格里用总分代替。
            </p>
          ) : null}
        </div>
        <button
          type="button"
          disabled={disabled}
          onClick={() => onFuse(baseLane, picks)}
          className="flex shrink-0 items-center gap-1.5 rounded-lg bg-primary px-3 py-2 text-xs font-medium text-primary-foreground hover:bg-primary-hover disabled:opacity-40"
        >
          <Combine size={14} /> 融合优点
        </button>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[420px] border-separate border-spacing-1 text-xs">
          <thead>
            <tr className="text-muted">
              <th className="w-16 text-left font-medium">维度</th>
              {lanes.map((lane) => (
                <th key={lane.lane} className="font-medium">
                  第 {lane.lane} 路 · {lane.style}
                  {lane.lane === baseLane ? <span className="ml-1 text-primary">底稿</span> : null}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {REVIEW_DIMENSIONS.map((dimension) => {
              const top = Math.max(...lanes.map((lane) => dimensionScore(lane, dimension)));
              return (
                <tr key={dimension}>
                  <td className="text-muted">{DIMENSION_LABELS[dimension]}</td>
                  {lanes.map((lane) => {
                    const score = dimensionScore(lane, dimension);
                    const selected = picks[dimension] === lane.lane;
                    return (
                      <td key={lane.lane}>
                        <button
                          type="button"
                          disabled={disabled}
                          title={lane.review?.highlights?.[dimension] || undefined}
                          onClick={() => setPicks((current) => ({ ...current, [dimension]: lane.lane }))}
                          className={`w-full rounded-md px-2 py-1 tabular-nums transition ${
                            selected
                              ? "bg-primary text-primary-foreground"
                              : "bg-surface-muted text-foreground hover:bg-indigo-50"
                          } ${score === top ? "font-bold" : ""}`}
                        >
                          {score}
                        </button>
                      </td>
                    );
                  })}
                </tr>
              );
            })}
            <tr>
              <td className="text-muted">总分</td>
              {lanes.map((lane) => (
                <td key={lane.lane} className="text-center font-semibold tabular-nums">
                  {lane.score ?? "-"}
                </td>
              ))}
            </tr>
          </tbody>
        </table>
      </div>
    </div>
  );
}
