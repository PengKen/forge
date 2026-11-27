"use client";

import { useState } from "react";
import {
  Check,
  Clipboard,
  Columns3,
  Download,
  Monitor,
  RefreshCw,
  Smartphone,
  Sparkles,
  Undo2,
} from "lucide-react";
import { FUSED_STYLE, type RaceLane } from "@/lib/generation-types";
import { withPreviewGuard } from "@/lib/preview-doc";
import { FusionPanel, canFuse, type FusionPicks } from "./fusion-panel";

export type LaneState = RaceLane;

type Props = {
  html: string;
  lanes: LaneState[];
  recommended?: number;
  generating: boolean;
  onSelectLane: (lane: LaneState) => void;
  onFuse: (baseLane: number, picks: FusionPicks) => void;
  chosenLane?: number;
  onReopenRace?: () => void;
  onCloseRace?: () => void;
};

type FrameSlots = { docs: [string, string]; front: 0 | 1 };

// New HTML loads in a hidden iframe and is swapped in after it loads, so streaming updates don't flash white.
const PreviewFrame = ({ html, title }: { html: string; title: string }) => {
  const [slots, setSlots] = useState<FrameSlots>({ docs: [html, ""], front: 0 });
  const back = slots.front === 0 ? 1 : 0;
  if (html !== slots.docs[slots.front] && html !== slots.docs[back]) {
    const docs: [string, string] = [...slots.docs];
    docs[back] = html;
    setSlots({ docs, front: slots.front });
  }

  const showBack = (loaded: string) => {
    if (!loaded) return;
    window.setTimeout(() => {
      setSlots((current) => {
        const hidden = current.front === 0 ? 1 : 0;
        return current.docs[hidden] === loaded ? { ...current, front: hidden } : current;
      });
    }, 120);
  };

  return (
    <div className="relative h-full w-full bg-white">
      {slots.docs.map((doc, index) => doc ? (
        <iframe
          key={index}
          title={index === slots.front ? title : `${title}（加载中）`}
          srcDoc={withPreviewGuard(doc)}
          sandbox="allow-scripts allow-forms allow-modals"
          aria-hidden={index !== slots.front}
          tabIndex={index === slots.front ? undefined : -1}
          onLoad={index === slots.front ? undefined : () => showBack(doc)}
          className={`absolute inset-0 h-full w-full bg-white ${
            index === slots.front ? "" : "pointer-events-none invisible"
          }`}
        />
      ) : null)}
    </div>
  );
};

export function PreviewPanel({
  html,
  lanes,
  recommended,
  generating,
  onSelectLane,
  onFuse,
  chosenLane,
  onReopenRace,
  onCloseRace,
}: Props) {
  const [tab, setTab] = useState<"preview" | "code">("preview");
  const [device, setDevice] = useState<"desktop" | "mobile">("desktop");
  const [refreshKey, setRefreshKey] = useState(0);
  const [laneRefresh, setLaneRefresh] = useState<Record<number, number>>({});
  const [copied, setCopied] = useState(false);
  const [codeLane, setCodeLane] = useState<number>();
  const racing = lanes.length > 1;
  const codeSource = racing
    ? lanes.find((lane) => lane.lane === codeLane) ||
      lanes.find((lane) => lane.lane === recommended) ||
      lanes[0]
    : undefined;
  const code = codeSource ? codeSource.html : html;
  const sourceLanes = lanes.filter((lane) => lane.style !== FUSED_STYLE);
  const showFusion =
    !generating && sourceLanes.length === lanes.length && canFuse(sourceLanes);

  const copy = async () => {
    let success = false;
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(code);
        success = true;
      }
    } catch {
      // Some browser contexts deny the Clipboard API; fall back to a temporary textarea.
    }
    if (!success) {
      const textarea = document.createElement("textarea");
      textarea.value = code;
      textarea.style.position = "fixed";
      textarea.style.opacity = "0";
      document.body.appendChild(textarea);
      textarea.select();
      success = document.execCommand("copy");
      textarea.remove();
    }
    if (!success) return;
    setCopied(true);
    setTimeout(() => setCopied(false), 1200);
  };

  const download = () => {
    const url = URL.createObjectURL(new Blob([code], { type: "text/html;charset=utf-8" }));
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = "index.html";
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 0);
  };

  return (
    <section className="flex min-h-0 min-w-0 flex-1 flex-col bg-surface-muted">
      <div className="flex min-h-14 flex-wrap items-center justify-between gap-2 border-b border-border bg-surface px-4">
        <div className="flex rounded-lg bg-surface-muted p-1 text-sm">
          {(["preview", "code"] as const).map((value) => (
            <button
              key={value}
              type="button"
              onClick={() => setTab(value)}
              className={`rounded-md px-3 py-1.5 font-medium ${
                tab === value ? "bg-surface text-foreground shadow-sm" : "text-muted"
              }`}
            >
              {value === "preview" ? "预览" : "代码"}
            </button>
          ))}
        </div>
        <div className="flex items-center gap-1">
          {racing && onCloseRace ? (
            <button
              type="button"
              onClick={onCloseRace}
              className="flex items-center gap-1.5 rounded-lg border border-border px-2.5 py-1.5 text-xs font-medium text-muted hover:bg-surface-muted hover:text-foreground"
            >
              <Undo2 size={14} /> 返回当前版本
            </button>
          ) : null}
          {!racing && onReopenRace ? (
            <button
              type="button"
              onClick={onReopenRace}
              title="查看本轮赛马的各路方案，可以重新选用"
              className="flex items-center gap-1.5 rounded-lg border border-border px-2.5 py-1.5 text-xs font-medium text-muted hover:bg-surface-muted hover:text-foreground"
            >
              <Columns3 size={14} /> 赛马方案
            </button>
          ) : null}
          {tab === "preview" && !racing ? (
            <>
              <button
                type="button"
                title="桌面宽度"
                onClick={() => setDevice("desktop")}
                className={`rounded-lg p-2 ${device === "desktop" ? "bg-surface-muted text-primary" : "text-muted"}`}
              >
                <Monitor size={17} />
              </button>
              <button
                type="button"
                title="手机宽度"
                onClick={() => setDevice("mobile")}
                className={`rounded-lg p-2 ${device === "mobile" ? "bg-surface-muted text-primary" : "text-muted"}`}
              >
                <Smartphone size={17} />
              </button>
              <button
                type="button"
                title="刷新预览"
                onClick={() => setRefreshKey((key) => key + 1)}
                className="rounded-lg p-2 text-muted hover:bg-surface-muted"
              >
                <RefreshCw size={17} />
              </button>
            </>
          ) : null}
          {tab === "code" ? (
            <>
              <button type="button" onClick={copy} className="rounded-lg p-2 text-muted hover:bg-surface-muted" title={copied ? "已复制" : "复制"}>
                {copied ? <Check size={17} /> : <Clipboard size={17} />}
              </button>
              <button type="button" onClick={download} className="rounded-lg p-2 text-muted hover:bg-surface-muted" title="下载">
                <Download size={17} />
              </button>
            </>
          ) : null}
        </div>
      </div>

      <div className="min-h-0 flex-1 p-3">
        {tab === "code" ? (
          <div className="flex h-full flex-col gap-2">
            {racing ? (
              <div className="flex flex-wrap gap-1.5 text-xs">
                {lanes.map((lane) => (
                  <button
                    key={lane.lane}
                    type="button"
                    onClick={() => setCodeLane(lane.lane)}
                    className={`rounded-full px-2.5 py-1 font-medium ${
                      codeSource?.lane === lane.lane
                        ? "bg-primary text-primary-foreground"
                        : "bg-surface text-muted hover:text-foreground"
                    }`}
                  >
                    {lane.style === FUSED_STYLE ? "融合版" : `第 ${lane.lane} 路 · ${lane.style}`}
                  </button>
                ))}
              </div>
            ) : null}
            <pre className="min-h-0 flex-1 overflow-auto rounded-xl border border-border bg-[#111827] p-5 text-xs leading-6 text-slate-200">
              <code>{code || "<!-- 生成的 HTML 将显示在这里 -->"}</code>
            </pre>
          </div>
        ) : racing ? (
          <div className="flex h-full flex-col gap-3">
          {showFusion ? (
            <FusionPanel
              key={sourceLanes.map((lane) => `${lane.lane}:${lane.score}`).join("|")}
              lanes={sourceLanes}
              disabled={generating}
              onFuse={onFuse}
            />
          ) : null}
          <div className={`grid min-h-0 flex-1 auto-rows-[minmax(420px,1fr)] gap-3 overflow-auto ${lanes.length > 3 ? "" : "lg:auto-rows-fr"} ${lanes.length === 3 ? "lg:grid-cols-3" : "lg:grid-cols-2"}`}>
            {lanes.map((lane) => (
              <div key={lane.lane} className="flex min-h-[420px] flex-col overflow-hidden rounded-xl border border-border bg-surface">
                <div className="flex items-center gap-2 border-b border-border p-3">
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 text-sm font-semibold">
                      <span className="truncate">
                        {lane.style === FUSED_STYLE ? "融合版" : lane.model}
                      </span>
                      {recommended === lane.lane ? (
                        <span className="flex shrink-0 items-center gap-1 rounded-full bg-indigo-50 px-2 py-0.5 text-[10px] text-primary">
                          <Sparkles size={10} /> 推荐
                        </span>
                      ) : null}
                      {chosenLane === lane.lane ? (
                        <span className="flex shrink-0 items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] text-emerald-700">
                          <Check size={10} /> 已选用
                        </span>
                      ) : null}
                    </div>
                    <p className="text-xs text-muted">
                      {lane.style} · {lane.status === "running" ? "生成中" : lane.status === "done" ? "已完成" : lane.status === "stopped" ? "已停止" : lane.status === "error" ? "生成失败" : "等待中"}
                      {lane.score !== undefined ? ` · ${lane.score} 分` : ""}
                    </p>
                  </div>
                  <button
                    type="button"
                    title="刷新预览"
                    disabled={!lane.html}
                    onClick={() =>
                      setLaneRefresh((current) => ({ ...current, [lane.lane]: (current[lane.lane] || 0) + 1 }))
                    }
                    className="shrink-0 rounded-lg p-1.5 text-muted hover:bg-surface-muted hover:text-foreground disabled:opacity-40"
                  >
                    <RefreshCw size={15} />
                  </button>
                  <button
                    type="button"
                    disabled={!lane.html || generating}
                    onClick={() => onSelectLane(lane)}
                    className="shrink-0 rounded-lg bg-primary px-2.5 py-1.5 text-xs font-medium text-primary-foreground disabled:opacity-40"
                  >
                    选用这个版本
                  </button>
                </div>
                <div className="min-h-0 flex-1">
                  {lane.html ? (
                    <PreviewFrame
                      key={laneRefresh[lane.lane] || 0}
                      html={lane.html}
                      title={`赛马方案 ${lane.lane}`}
                    />
                  ) : (
                    <div className="grid h-full place-items-center text-xs text-muted">等待工程师输出…</div>
                  )}
                </div>
              </div>
            ))}
          </div>
          </div>
        ) : (
          <div
            className={`mx-auto h-full overflow-hidden rounded-xl border border-border bg-white shadow-sm transition-all ${
              device === "mobile" ? "max-w-[390px]" : "max-w-full"
            }`}
          >
            {html ? (
              <PreviewFrame key={refreshKey} html={html} title="应用实时预览" />
            ) : (
              <div className="grid h-full place-items-center px-6 text-center text-sm text-muted">
                输入需求后，应用会在这里实时出现
              </div>
            )}
          </div>
        )}
      </div>
    </section>
  );
}
