"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { FormEvent, useState } from "react";
import {
  Check,
  Clipboard,
  ExternalLink,
  LoaderCircle,
  Upload,
  X,
} from "lucide-react";
import type { GalleryCategory } from "@/lib/gallery-data";
import type { WorkspaceProject } from "@/lib/generation-types";
import { withBasePath, withoutBasePath } from "@/lib/base-path";

const categories: GalleryCategory[] = ["效率工具", "生活方式", "创意互动"];

export function PublishDialog({
  project,
  onClose,
}: {
  project: WorkspaceProject;
  onClose: () => void;
}) {
  const router = useRouter();
  const [title, setTitle] = useState(project.title);
  const [description, setDescription] = useState(
    "由 Forge AI 团队生成，可直接在线体验。",
  );
  const [category, setCategory] = useState<GalleryCategory>("效率工具");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [shareUrl, setShareUrl] = useState("");
  const [copied, setCopied] = useState(false);

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setPending(true);
    setError("");
    try {
      const response = await fetch(withBasePath("/api/apps"), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sourceProjectId: project.id,
          title,
          description,
          category,
          html: project.html,
        }),
      });
      const result = (await response.json()) as { error?: string; shareUrl?: string };
      if (response.status === 401) {
        const callbackURL = withoutBasePath(
          `${window.location.pathname}${window.location.search}`,
        );
        router.push(`/login?callbackURL=${encodeURIComponent(callbackURL)}`);
        return;
      }
      if (!response.ok || !result.shareUrl) {
        setError(result.error || "发布失败，请稍后重试");
        return;
      }
      setShareUrl(result.shareUrl);
    } catch {
      setError("网络请求失败，请稍后重试");
    } finally {
      setPending(false);
    }
  };

  const copy = async () => {
    await navigator.clipboard.writeText(`${window.location.origin}${shareUrl}`);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1200);
  };

  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-slate-950/50 p-4 backdrop-blur-sm">
      <section className="w-full max-w-lg rounded-3xl border border-border bg-surface p-6 shadow-2xl sm:p-8">
        <div className="flex items-start gap-4">
          <div className="grid size-11 shrink-0 place-items-center rounded-xl bg-primary text-primary-foreground">
            {shareUrl ? <Check size={19} /> : <Upload size={19} />}
          </div>
          <div className="min-w-0 flex-1">
            <h2 className="text-xl font-semibold">
              {shareUrl ? "发布成功" : "发布到应用广场"}
            </h2>
            <p className="mt-1 text-sm text-muted">
              {shareUrl
                ? "作品已保存到云端，任何人都可以通过链接访问。"
                : "发布后将生成公开分享链接，你可以随时下架。"}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-2 text-muted hover:bg-surface-muted"
            title="关闭"
          >
            <X size={18} />
          </button>
        </div>

        {shareUrl ? (
          <div className="mt-7">
            <div className="flex items-center gap-2 rounded-xl border border-border bg-surface-muted p-2">
              <code className="min-w-0 flex-1 truncate px-2 text-xs">{shareUrl}</code>
              <button
                type="button"
                onClick={copy}
                className="rounded-lg border border-border bg-surface p-2"
                title="复制链接"
              >
                {copied ? <Check size={15} /> : <Clipboard size={15} />}
              </button>
              <Link
                href={withoutBasePath(shareUrl)}
                target="_blank"
                className="rounded-lg bg-primary p-2 text-primary-foreground"
                title="打开作品"
              >
                <ExternalLink size={15} />
              </Link>
            </div>
            <div className="mt-4 flex justify-end gap-2">
              <Link
                href="/my/apps"
                className="rounded-xl border border-border px-4 py-2.5 text-sm font-medium hover:bg-surface-muted"
              >
                管理我的发布
              </Link>
              <button
                type="button"
                onClick={onClose}
                className="rounded-xl bg-foreground px-4 py-2.5 text-sm font-medium text-background"
              >
                完成
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={submit} className="mt-7 space-y-4">
            <label className="block text-sm font-medium">
              作品名称
              <input
                required
                maxLength={120}
                value={title}
                onChange={(event) => setTitle(event.target.value)}
                className="mt-2 w-full rounded-xl border border-border bg-background px-4 py-3 outline-none focus:border-primary"
              />
            </label>
            <label className="block text-sm font-medium">
              简介
              <textarea
                required
                maxLength={500}
                rows={3}
                value={description}
                onChange={(event) => setDescription(event.target.value)}
                className="mt-2 w-full resize-none rounded-xl border border-border bg-background px-4 py-3 outline-none focus:border-primary"
              />
            </label>
            <label className="block text-sm font-medium">
              分类
              <select
                value={category}
                onChange={(event) => setCategory(event.target.value as GalleryCategory)}
                className="mt-2 w-full rounded-xl border border-border bg-background px-4 py-3 outline-none focus:border-primary"
              >
                {categories.map((item) => (
                  <option key={item}>{item}</option>
                ))}
              </select>
            </label>
            {error ? <p className="text-sm text-red-600">{error}</p> : null}
            <button
              type="submit"
              disabled={pending}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-primary px-4 py-3 font-medium text-primary-foreground disabled:opacity-60"
            >
              {pending ? <LoaderCircle className="animate-spin" size={17} /> : <Upload size={17} />}
              {pending ? "正在发布…" : "确认公开发布"}
            </button>
          </form>
        )}
      </section>
    </div>
  );
}
