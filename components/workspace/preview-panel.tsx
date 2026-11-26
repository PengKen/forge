"use client";

import { useState } from "react";
import {
  Check,
  Clipboard,
  Download,
  Monitor,
  RefreshCw,
  Smartphone,
  Sparkles,
} from "lucide-react";

export type LaneState = {
  lane: number;
  model: string;
  style: string;
  html: string;
  status: "waiting" | "running" | "done" | "stopped" | "error";
  score?: number;
};

type Props = {
  html: string;
  lanes: LaneState[];
  recommended?: number;
  generating: boolean;
  onSelectLane: (lane: LaneState) => void;
};

const PreviewFrame = ({ html, title }: { html: string; title: string }) => (
  <iframe
    title={title}
    srcDoc={html}
    sandbox="allow-scripts allow-forms allow-modals"
    className="h-full w-full bg-white"
  />
);

export function PreviewPanel({ html, lanes, recommended, generating, onSelectLane }: Props) {
  const [tab, setTab] = useState<"preview" | "code">("preview");
  const [device, setDevice] = useState<"desktop" | "mobile">("desktop");
  const [refreshKey, setRefreshKey] = useState(0);
  const [copied, setCopied] = useState(false);
  const racing = lanes.length > 1;

  const copy = async () => {
    let success = false;
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(html);
        success = true;
      }
    } catch {
      // Some browser contexts deny the Clipboard API; fall back to a temporary textarea.
    }
    if (!success) {
      const textarea = document.createElement("textarea");
      textarea.value = html;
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
    const url = URL.createObjectURL(new Blob([html], { type: "text/html;charset=utf-8" }));
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = "index.html";
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 0);
  };

  return (
    <section className="flex min-h-0 flex-1 flex-col bg-surface-muted">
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
          <pre className="h-full overflow-auto rounded-xl border border-border bg-[#111827] p-5 text-xs leading-6 text-slate-200">
            <code>{html || "<!-- 生成的 HTML 将显示在这里 -->"}</code>
          </pre>
        ) : racing ? (
          <div className={`grid h-full auto-rows-[minmax(420px,1fr)] gap-3 overflow-auto lg:auto-rows-fr ${lanes.length === 3 ? "lg:grid-cols-3" : "lg:grid-cols-2"}`}>
            {lanes.map((lane) => (
              <div key={lane.lane} className="flex min-h-[420px] flex-col overflow-hidden rounded-xl border border-border bg-surface">
                <div className="flex items-center gap-2 border-b border-border p-3">
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 text-sm font-semibold">
                      <span className="truncate">{lane.model}</span>
                      {recommended === lane.lane ? (
                        <span className="flex shrink-0 items-center gap-1 rounded-full bg-indigo-50 px-2 py-0.5 text-[10px] text-primary">
                          <Sparkles size={10} /> 推荐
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
                    disabled={!lane.html || generating}
                    onClick={() => onSelectLane(lane)}
                    className="shrink-0 rounded-lg bg-primary px-2.5 py-1.5 text-xs font-medium text-primary-foreground disabled:opacity-40"
                  >
                    选用这个版本
                  </button>
                </div>
                <div className="min-h-0 flex-1">
                  {lane.html ? <PreviewFrame html={lane.html} title={`赛马方案 ${lane.lane}`} /> : (
                    <div className="grid h-full place-items-center text-xs text-muted">等待工程师输出…</div>
                  )}
                </div>
              </div>
            ))}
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
