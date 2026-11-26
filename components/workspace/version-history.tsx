"use client";

import { useEffect, useState } from "react";
import { GitBranch, RotateCcw, Trash2 } from "lucide-react";
import type { WorkspaceVersion } from "@/lib/generation-types";
import {
  deleteWorkspaceVersion,
  listWorkspaceVersions,
} from "@/lib/version-storage";

export function VersionHistory({
  projectId,
  refreshToken,
  onRestore,
}: {
  projectId: string;
  refreshToken: number;
  onRestore: (version: WorkspaceVersion) => void;
}) {
  const [open, setOpen] = useState(false);
  const [versions, setVersions] = useState<WorkspaceVersion[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    void listWorkspaceVersions(projectId)
      .then((items) => {
        if (!cancelled) setVersions(items);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [open, projectId, refreshToken]);

  const remove = async (id: string) => {
    await deleteWorkspaceVersion(id);
    setVersions((current) => current.filter((item) => item.id !== id));
  };

  const toggleOpen = () => {
    const next = !open;
    if (next) setLoading(true);
    setOpen(next);
  };

  return (
    <div className="relative">
      <button
        type="button"
        onClick={toggleOpen}
        className="flex items-center gap-1.5 rounded-lg border border-border px-3 py-2 text-xs font-medium hover:bg-surface-muted"
      >
        <GitBranch size={15} />
        <span className="hidden lg:inline">版本</span>
      </button>
      {open ? (
        <div className="absolute right-0 top-11 z-30 w-80 overflow-hidden rounded-xl border border-border bg-surface p-2 shadow-xl">
          <div className="flex items-center justify-between px-2 py-1.5">
            <span className="text-xs font-semibold text-muted">版本记录</span>
            <span className="text-[10px] text-muted">最多保留 50 个</span>
          </div>
          <div className="max-h-80 overflow-auto">
            {loading ? (
              <p className="px-3 py-8 text-center text-xs text-muted">正在加载版本…</p>
            ) : versions.length ? (
              versions.map((version, index) => (
                <div
                  key={version.id}
                  className="group flex items-start gap-2 rounded-lg px-2 py-2 hover:bg-surface-muted"
                >
                  <button
                    type="button"
                    onClick={() => {
                      onRestore(version);
                      setOpen(false);
                    }}
                    className="min-w-0 flex-1 text-left"
                  >
                    <div className="truncate text-sm font-medium">
                      {index === 0 ? "最新版本" : `版本 ${versions.length - index}`}
                    </div>
                    <div className="mt-0.5 truncate text-[11px] text-muted">
                      {version.prompt}
                    </div>
                    <div className="mt-1 text-[10px] text-muted">
                      {new Date(version.createdAt).toLocaleString("zh-CN")}
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() => onRestore(version)}
                    className="rounded p-1.5 text-muted hover:text-primary"
                    title="恢复此版本"
                  >
                    <RotateCcw size={13} />
                  </button>
                  <button
                    type="button"
                    onClick={() => remove(version.id)}
                    className="rounded p-1.5 text-muted hover:text-red-600"
                    title="删除版本"
                  >
                    <Trash2 size={13} />
                  </button>
                </div>
              ))
            ) : (
              <p className="px-3 py-8 text-center text-xs text-muted">
                完成一次生成后会自动创建版本
              </p>
            )}
          </div>
        </div>
      ) : null}
    </div>
  );
}
