"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { LogIn, LogOut, UserRound } from "lucide-react";
import { signOut, useSession } from "@/lib/auth-client";

export function AccountMenu({ compact = false }: { compact?: boolean }) {
  const router = useRouter();
  const { data, isPending } = useSession();

  if (isPending) {
    return <div className="h-9 w-20 animate-pulse rounded-lg bg-surface-muted" />;
  }

  if (!data?.user) {
    return (
      <Link
        href="/login"
        className="flex items-center gap-1.5 rounded-lg border border-border px-3 py-2 text-xs font-medium transition hover:bg-surface-muted"
      >
        <LogIn size={14} /> {compact ? "登录" : "登录 / 注册"}
      </Link>
    );
  }

  const logout = async () => {
    await signOut();
    router.push("/");
    router.refresh();
  };

  return (
    <div className="flex items-center gap-1.5">
      <Link
        href="/my/apps"
        className="flex max-w-36 items-center gap-1.5 rounded-lg border border-border px-3 py-2 text-xs font-medium transition hover:bg-surface-muted"
        title="我的发布"
      >
        <UserRound size={14} />
        <span className="truncate">{compact ? "我的发布" : data.user.name}</span>
      </Link>
      <button
        type="button"
        onClick={logout}
        className="rounded-lg border border-border p-2 text-muted transition hover:bg-surface-muted hover:text-foreground"
        title="退出登录"
      >
        <LogOut size={14} />
      </button>
    </div>
  );
}
