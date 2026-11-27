"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import {
  ArrowLeft,
  Check,
  Clipboard,
  Code2,
  ExternalLink,
  MonitorPlay,
  PencilLine,
  RefreshCw,
  Sparkles,
  X,
} from "lucide-react";
import {
  builtinGalleryApps,
  galleryCategories,
  type GalleryApp,
  type GalleryCategory,
} from "@/lib/gallery-data";
import {
  createWorkspaceFromGallery,
} from "@/lib/gallery-storage";
import { AccountMenu } from "@/components/auth/account-menu";
import { withPreviewGuard } from "@/lib/preview-doc";

const AppFrame = ({
  app,
  interactive = false,
}: {
  app: GalleryApp;
  interactive?: boolean;
}) => (
  <iframe
    title={`${app.title}预览`}
    srcDoc={withPreviewGuard(app.html)}
    sandbox="allow-scripts allow-forms allow-modals"
    className={`h-full w-full bg-white ${interactive ? "" : "pointer-events-none"}`}
    loading="lazy"
  />
);

export function GalleryClient({ cloudApps = [] }: { cloudApps?: GalleryApp[] }) {
  const router = useRouter();
  const [category, setCategory] = useState<"全部" | GalleryCategory>("全部");
  const [selected, setSelected] = useState<GalleryApp | null>(null);
  const [tab, setTab] = useState<"preview" | "code">("preview");
  const [copied, setCopied] = useState(false);
  const [refreshKey, setRefreshKey] = useState(0);

  const apps = useMemo(() => {
    const all = [...cloudApps, ...builtinGalleryApps];
    return category === "全部"
      ? all
      : all.filter((app) => app.category === category);
  }, [category, cloudApps]);

  const openApp = (app: GalleryApp) => {
    setSelected(app);
    setTab("preview");
    setCopied(false);
  };

  const continueCreating = (app: GalleryApp) => {
    const project = createWorkspaceFromGallery(app);
    setSelected(null);
    router.push(`/workspace?id=${project.id}`);
  };

  const copyCode = async () => {
    if (!selected) return;
    await navigator.clipboard.writeText(selected.html);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1200);
  };

  return (
    <main className="min-h-screen bg-background text-foreground">
      <header className="sticky top-0 z-30 border-b border-border/80 bg-background/90 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-7xl items-center gap-3 px-5 sm:px-8">
          <Link
            href="/"
            className="rounded-lg p-2 text-muted transition hover:bg-surface-muted hover:text-foreground"
            title="返回首页"
          >
            <ArrowLeft size={19} />
          </Link>
          <div className="grid size-9 place-items-center rounded-xl bg-primary text-primary-foreground">
            <Sparkles size={17} />
          </div>
          <div className="min-w-0 flex-1">
            <div className="text-sm font-bold">Forge 应用广场</div>
            <div className="truncate text-xs text-muted">发现并体验 AI 创作的应用</div>
          </div>
          <Link
            href="/workspace"
            className="rounded-lg border border-border px-3 py-2 text-xs font-medium transition hover:bg-surface-muted"
          >
            我的项目
          </Link>
          <AccountMenu compact />
        </div>
      </header>

      <section className="border-b border-border bg-gradient-to-b from-indigo-50/70 to-background px-5 py-16 sm:px-8 sm:py-20">
        <div className="mx-auto max-w-7xl">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-indigo-100 bg-white/80 px-3 py-1.5 text-xs font-medium text-primary">
            <Sparkles size={13} /> AI 创作灵感库
          </span>
          <h1 className="mt-5 max-w-3xl text-4xl font-bold tracking-tight sm:text-5xl">
            每一个想法，都值得被体验
          </h1>
          <p className="mt-4 max-w-2xl text-base leading-7 text-muted">
            浏览精选作品，直接体验完整交互，或复制到工作台继续创造属于你的版本。
          </p>
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-5 py-10 sm:px-8 sm:py-14">
        <div className="mb-8 flex flex-wrap items-center justify-between gap-4">
          <div className="flex flex-wrap gap-2">
            {galleryCategories.map((item) => (
              <button
                key={item}
                type="button"
                onClick={() => setCategory(item)}
                className={`rounded-full px-4 py-2 text-sm font-medium transition ${
                  category === item
                    ? "bg-foreground text-background"
                    : "border border-border bg-surface text-muted hover:text-foreground"
                }`}
              >
                {item}
              </button>
            ))}
          </div>
          <p className="text-sm text-muted">共 {apps.length} 个作品</p>
        </div>

        {apps.length ? (
          <div className="grid gap-6 md:grid-cols-2 xl:grid-cols-3">
            {apps.map((app) => (
              <article
                key={app.id}
                className="group overflow-hidden rounded-2xl border border-border bg-surface shadow-sm transition hover:-translate-y-1 hover:shadow-xl"
              >
                <button
                  type="button"
                  onClick={() => openApp(app)}
                  className="block aspect-[16/10] w-full overflow-hidden border-b border-border bg-surface-muted text-left"
                  aria-label={`体验${app.title}`}
                >
                  <AppFrame app={app} />
                </button>
                <div className="p-5">
                  <div className="flex items-start gap-3">
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <h2 className="truncate text-lg font-semibold">{app.title}</h2>
                        <span className="shrink-0 rounded-full bg-indigo-50 px-2 py-0.5 text-[10px] font-medium text-primary">
                          {app.source === "cloud" ? "社区作品" : "精选"}
                        </span>
                      </div>
                      <p className="mt-2 line-clamp-2 min-h-10 text-sm leading-5 text-muted">
                        {app.description}
                      </p>
                    </div>
                  </div>
                  <div className="mt-5 flex items-center justify-between">
                    <span className="text-xs text-muted">
                      {app.category}
                      {app.authorName ? ` · ${app.authorName}` : ""}
                    </span>
                    <div className="flex items-center gap-2">
                      {app.source === "cloud" && app.slug ? (
                        <Link
                          href={`/p/${app.slug}`}
                          className="rounded-lg border border-border p-2 text-muted hover:text-foreground"
                          title="打开分享页"
                        >
                          <ExternalLink size={14} />
                        </Link>
                      ) : null}
                      <button
                        type="button"
                        onClick={() => openApp(app)}
                        className="flex items-center gap-1.5 rounded-lg bg-primary px-3 py-2 text-xs font-medium text-primary-foreground"
                      >
                        <MonitorPlay size={14} /> 立即体验
                      </button>
                    </div>
                  </div>
                </div>
              </article>
            ))}
          </div>
        ) : (
          <div className="rounded-2xl border border-dashed border-border py-24 text-center text-sm text-muted">
            这个分类暂时还没有作品
          </div>
        )}
      </section>

      {selected ? (
        <div className="fixed inset-0 z-50 flex bg-slate-950/55 p-3 backdrop-blur-sm sm:p-6">
          <section className="mx-auto flex h-full w-full max-w-7xl flex-col overflow-hidden rounded-2xl border border-border bg-surface shadow-2xl">
            <header className="flex min-h-16 flex-wrap items-center gap-3 border-b border-border px-4 sm:px-5">
              <div className="min-w-0 flex-1">
                <h2 className="truncate text-sm font-semibold">{selected.title}</h2>
                <p className="truncate text-xs text-muted">{selected.description}</p>
              </div>
              <div className="flex rounded-lg bg-surface-muted p-1 text-xs">
                <button
                  type="button"
                  onClick={() => setTab("preview")}
                  className={`rounded-md px-3 py-1.5 ${tab === "preview" ? "bg-surface shadow-sm" : "text-muted"}`}
                >
                  体验
                </button>
                <button
                  type="button"
                  onClick={() => setTab("code")}
                  className={`rounded-md px-3 py-1.5 ${tab === "code" ? "bg-surface shadow-sm" : "text-muted"}`}
                >
                  代码
                </button>
              </div>
              {tab === "code" ? (
                <button
                  type="button"
                  onClick={copyCode}
                  className="rounded-lg border border-border p-2 text-muted hover:text-foreground"
                  title="复制代码"
                >
                  {copied ? <Check size={16} /> : <Clipboard size={16} />}
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => setRefreshKey((key) => key + 1)}
                  className="rounded-lg border border-border p-2 text-muted hover:text-foreground"
                  title="刷新预览"
                >
                  <RefreshCw size={16} />
                </button>
              )}
              <button
                type="button"
                onClick={() => continueCreating(selected)}
                className="flex items-center gap-1.5 rounded-lg bg-primary px-3 py-2 text-xs font-medium text-primary-foreground"
              >
                <PencilLine size={14} /> <span className="hidden sm:inline">继续创作</span>
              </button>
              <button
                type="button"
                onClick={() => setSelected(null)}
                className="rounded-lg p-2 text-muted hover:bg-surface-muted"
                title="关闭"
              >
                <X size={18} />
              </button>
            </header>
            <div className="min-h-0 flex-1 bg-surface-muted p-2 sm:p-4">
              {tab === "preview" ? (
                <div className="h-full overflow-hidden rounded-xl border border-border bg-white">
                  <AppFrame key={refreshKey} app={selected} interactive />
                </div>
              ) : (
                <pre className="h-full overflow-auto rounded-xl bg-[#111827] p-5 text-xs leading-6 text-slate-200">
                  <code>{selected.html}</code>
                </pre>
              )}
            </div>
            <footer className="flex items-center gap-2 border-t border-border px-4 py-2 text-xs text-muted">
              <Code2 size={13} /> 单文件 HTML · 沙箱安全预览
            </footer>
          </section>
        </div>
      ) : null}
    </main>
  );
}
