"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import {
  ArrowLeft,
  Check,
  Clipboard,
  Code2,
  MonitorPlay,
  PencilLine,
  RefreshCw,
} from "lucide-react";
import type { CloudGalleryApp } from "@/lib/published-apps";
import { createWorkspaceFromGallery } from "@/lib/gallery-storage";
import { AccountMenu } from "@/components/auth/account-menu";
import { withPreviewGuard } from "@/lib/preview-doc";

export function PublicAppClient({ app }: { app: CloudGalleryApp }) {
  const router = useRouter();
  const [tab, setTab] = useState<"preview" | "code">("preview");
  const [copied, setCopied] = useState(false);
  const [refreshKey, setRefreshKey] = useState(0);

  const continueCreating = () => {
    const project = createWorkspaceFromGallery(app);
    router.push(`/workspace?id=${project.id}`);
  };

  const copyLink = async () => {
    await navigator.clipboard.writeText(window.location.href);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1200);
  };

  return (
    <main className="flex h-dvh min-h-[640px] flex-col bg-background text-foreground">
      <header className="flex min-h-16 shrink-0 flex-wrap items-center gap-3 border-b border-border bg-surface px-3 sm:px-5">
        <Link href="/gallery" className="rounded-lg p-2 text-muted hover:bg-surface-muted">
          <ArrowLeft size={18} />
        </Link>
        <div className="min-w-0 flex-1">
          <h1 className="truncate text-sm font-semibold">{app.title}</h1>
          <p className="truncate text-xs text-muted">
            {app.authorName} · {app.category}
          </p>
        </div>
        <div className="flex rounded-lg bg-surface-muted p-1 text-xs">
          <button
            type="button"
            onClick={() => setTab("preview")}
            className={`flex items-center gap-1.5 rounded-md px-3 py-1.5 ${tab === "preview" ? "bg-surface shadow-sm" : "text-muted"}`}
          >
            <MonitorPlay size={13} /> 体验
          </button>
          <button
            type="button"
            onClick={() => setTab("code")}
            className={`flex items-center gap-1.5 rounded-md px-3 py-1.5 ${tab === "code" ? "bg-surface shadow-sm" : "text-muted"}`}
          >
            <Code2 size={13} /> 代码
          </button>
        </div>
        {tab === "preview" ? (
          <button
            type="button"
            onClick={() => setRefreshKey((key) => key + 1)}
            className="rounded-lg border border-border p-2 text-muted hover:text-foreground"
            title="刷新预览"
          >
            <RefreshCw size={15} />
          </button>
        ) : null}
        <button
          type="button"
          onClick={copyLink}
          className="rounded-lg border border-border p-2 text-muted hover:text-foreground"
          title="复制分享链接"
        >
          {copied ? <Check size={15} /> : <Clipboard size={15} />}
        </button>
        <button
          type="button"
          onClick={continueCreating}
          className="flex items-center gap-1.5 rounded-lg bg-primary px-3 py-2 text-xs font-medium text-primary-foreground"
        >
          <PencilLine size={14} /> <span className="hidden sm:inline">继续创作</span>
        </button>
        <div className="hidden sm:block">
          <AccountMenu compact />
        </div>
      </header>

      <section className="min-h-0 flex-1 bg-surface-muted p-2 sm:p-4">
        {tab === "preview" ? (
          <div className="h-full overflow-hidden rounded-xl border border-border bg-white shadow-sm">
            <iframe
              key={refreshKey}
              title={app.title}
              srcDoc={withPreviewGuard(app.html)}
              sandbox="allow-scripts allow-forms allow-modals"
              className="h-full w-full bg-white"
            />
          </div>
        ) : (
          <pre className="h-full overflow-auto rounded-xl bg-[#111827] p-5 text-xs leading-6 text-slate-200">
            <code>{app.html}</code>
          </pre>
        )}
      </section>
      <footer className="flex shrink-0 items-center justify-between gap-3 border-t border-border bg-surface px-4 py-2 text-xs text-muted">
        <span>{app.description}</span>
        <span className="hidden shrink-0 sm:inline">
          发布于 {new Date(app.createdAt).toLocaleDateString("zh-CN")}
        </span>
      </footer>
    </main>
  );
}
