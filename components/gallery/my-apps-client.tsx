"use client";

import Link from "next/link";
import { useState } from "react";
import {
  ArrowLeft,
  Check,
  Clipboard,
  ExternalLink,
  Eye,
  EyeOff,
  Trash2,
} from "lucide-react";
import type { CloudGalleryApp } from "@/lib/published-apps";
import { AccountMenu } from "@/components/auth/account-menu";
import { withBasePath } from "@/lib/base-path";

export function MyAppsClient({ initialApps }: { initialApps: CloudGalleryApp[] }) {
  const [apps, setApps] = useState(initialApps);
  const [copied, setCopied] = useState<string>();

  const updateStatus = async (
    app: CloudGalleryApp,
    status: "published" | "unpublished",
  ) => {
    const response = await fetch(withBasePath(`/api/apps/${app.id}`), {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status }),
    });
    if (!response.ok) return;
    setApps((current) =>
      current.map((item) => (item.id === app.id ? { ...item, status } : item)),
    );
  };

  const remove = async (app: CloudGalleryApp) => {
    if (!window.confirm(`确认永久删除“${app.title}”吗？`)) return;
    const response = await fetch(withBasePath(`/api/apps/${app.id}`), { method: "DELETE" });
    if (response.ok) {
      setApps((current) => current.filter((item) => item.id !== app.id));
    }
  };

  const copy = async (app: CloudGalleryApp) => {
    const url = `${window.location.origin}${withBasePath(`/p/${app.slug}`)}`;
    await navigator.clipboard.writeText(url);
    setCopied(app.id);
    window.setTimeout(() => setCopied(undefined), 1200);
  };

  return (
    <main className="min-h-screen bg-background text-foreground">
      <header className="border-b border-border bg-surface">
        <div className="mx-auto flex h-16 max-w-6xl items-center gap-3 px-5 sm:px-8">
          <Link href="/" className="rounded-lg p-2 text-muted hover:bg-surface-muted">
            <ArrowLeft size={18} />
          </Link>
          <div className="min-w-0 flex-1">
            <div className="text-sm font-bold">我的发布</div>
            <div className="text-xs text-muted">管理公开作品和分享链接</div>
          </div>
          <Link
            href="/gallery"
            className="rounded-lg border border-border px-3 py-2 text-xs font-medium hover:bg-surface-muted"
          >
            应用广场
          </Link>
          <AccountMenu compact />
        </div>
      </header>

      <section className="mx-auto max-w-6xl px-5 py-10 sm:px-8 sm:py-14">
        <div className="mb-8">
          <h1 className="text-3xl font-bold tracking-tight">已发布作品</h1>
          <p className="mt-2 text-sm text-muted">
            公开作品会显示在应用广场；下架后数据仍保留，但分享链接暂不可访问。
          </p>
        </div>

        {apps.length ? (
          <div className="space-y-4">
            {apps.map((app) => (
              <article
                key={app.id}
                className="flex flex-col gap-4 rounded-2xl border border-border bg-surface p-5 sm:flex-row sm:items-center"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="font-semibold">{app.title}</h2>
                    <span
                      className={`rounded-full px-2 py-0.5 text-[10px] font-medium ${
                        app.status === "published"
                          ? "bg-emerald-50 text-emerald-700"
                          : "bg-slate-100 text-slate-600"
                      }`}
                    >
                      {app.status === "published" ? "已公开" : "已下架"}
                    </span>
                  </div>
                  <p className="mt-1 line-clamp-1 text-sm text-muted">{app.description}</p>
                  <p className="mt-2 text-xs text-muted">
                    {app.category} · {new Date(app.createdAt).toLocaleString("zh-CN")}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {app.status === "published" ? (
                    <>
                      <Link
                        href={`/p/${app.slug}`}
                        target="_blank"
                        className="rounded-lg border border-border p-2 text-muted hover:text-foreground"
                        title="打开分享页"
                      >
                        <ExternalLink size={15} />
                      </Link>
                      <button
                        type="button"
                        onClick={() => copy(app)}
                        className="rounded-lg border border-border p-2 text-muted hover:text-foreground"
                        title="复制链接"
                      >
                        {copied === app.id ? <Check size={15} /> : <Clipboard size={15} />}
                      </button>
                    </>
                  ) : null}
                  <button
                    type="button"
                    onClick={() =>
                      updateStatus(
                        app,
                        app.status === "published" ? "unpublished" : "published",
                      )
                    }
                    className="flex items-center gap-1.5 rounded-lg border border-border px-3 py-2 text-xs font-medium hover:bg-surface-muted"
                  >
                    {app.status === "published" ? <EyeOff size={14} /> : <Eye size={14} />}
                    {app.status === "published" ? "下架" : "重新公开"}
                  </button>
                  <button
                    type="button"
                    onClick={() => remove(app)}
                    className="rounded-lg border border-red-100 p-2 text-red-600 hover:bg-red-50"
                    title="删除"
                  >
                    <Trash2 size={15} />
                  </button>
                </div>
              </article>
            ))}
          </div>
        ) : (
          <div className="rounded-2xl border border-dashed border-border py-24 text-center">
            <p className="text-sm text-muted">还没有公开发布的作品</p>
            <Link
              href="/workspace"
              className="mt-4 inline-flex rounded-xl bg-primary px-4 py-2.5 text-sm font-medium text-primary-foreground"
            >
              去创建应用
            </Link>
          </div>
        )}
      </section>
    </main>
  );
}
