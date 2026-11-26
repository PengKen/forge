"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { FormEvent, useState } from "react";
import { ArrowRight, Hammer, LoaderCircle } from "lucide-react";
import { signIn, signUp } from "@/lib/auth-client";
import { withBasePath, withoutBasePath } from "@/lib/base-path";

export function AuthForm({ mode }: { mode: "login" | "register" }) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);

  const rawCallback = searchParams.get("callbackURL") || "/";
  const callbackURL =
    rawCallback.startsWith("/") && !rawCallback.startsWith("//") ? rawCallback : "/";

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError("");
    setPending(true);
    try {
      const result =
        mode === "register"
          ? await signUp.email({
              name: name.trim(),
              email: email.trim(),
              password,
              callbackURL: withBasePath(callbackURL),
            })
          : await signIn.email({
              email: email.trim(),
              password,
              callbackURL: withBasePath(callbackURL),
            });

      if (result.error) {
        setError(
          result.error.code === "USER_ALREADY_EXISTS"
            ? "该邮箱已经注册"
            : mode === "login"
              ? "邮箱或密码不正确"
              : result.error.message || "注册失败，请稍后重试",
        );
        return;
      }
      router.push(withoutBasePath(callbackURL));
      router.refresh();
    } catch {
      setError("网络请求失败，请稍后重试");
    } finally {
      setPending(false);
    }
  };

  return (
    <main className="grid min-h-screen place-items-center bg-surface-muted px-5 py-10">
      <section className="w-full max-w-md rounded-3xl border border-border bg-surface p-7 shadow-xl shadow-slate-200/50 sm:p-9">
        <Link href="/" className="mb-8 flex items-center gap-2.5">
          <span className="grid size-10 place-items-center rounded-xl bg-primary text-primary-foreground">
            <Hammer size={18} />
          </span>
          <span className="font-semibold">Forge · AI 应用工坊</span>
        </Link>
        <h1 className="text-2xl font-bold tracking-tight">
          {mode === "login" ? "欢迎回来" : "创建你的账号"}
        </h1>
        <p className="mt-2 text-sm leading-6 text-muted">
          {mode === "login"
            ? "登录后即可真实发布应用并管理公开作品。"
            : "注册后，你的作品可以发布到公开应用广场。"}
        </p>

        <form onSubmit={submit} className="mt-7 space-y-4">
          {mode === "register" ? (
            <label className="block text-sm font-medium">
              昵称
              <input
                required
                minLength={2}
                maxLength={40}
                value={name}
                onChange={(event) => setName(event.target.value)}
                className="mt-2 w-full rounded-xl border border-border bg-background px-4 py-3 outline-none transition focus:border-primary focus:ring-2 focus:ring-primary/10"
                placeholder="你的名字"
              />
            </label>
          ) : null}
          <label className="block text-sm font-medium">
            邮箱
            <input
              required
              type="email"
              autoComplete="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              className="mt-2 w-full rounded-xl border border-border bg-background px-4 py-3 outline-none transition focus:border-primary focus:ring-2 focus:ring-primary/10"
              placeholder="name@example.com"
            />
          </label>
          <label className="block text-sm font-medium">
            密码
            <input
              required
              type="password"
              minLength={8}
              maxLength={128}
              autoComplete={mode === "login" ? "current-password" : "new-password"}
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              className="mt-2 w-full rounded-xl border border-border bg-background px-4 py-3 outline-none transition focus:border-primary focus:ring-2 focus:ring-primary/10"
              placeholder="至少 8 位"
            />
          </label>
          {error ? (
            <p className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700">{error}</p>
          ) : null}
          <button
            type="submit"
            disabled={pending}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-primary px-4 py-3 font-medium text-primary-foreground transition hover:bg-primary/90 disabled:opacity-60"
          >
            {pending ? <LoaderCircle className="animate-spin" size={17} /> : null}
            {mode === "login" ? "登录" : "注册并登录"}
            {!pending ? <ArrowRight size={16} /> : null}
          </button>
        </form>

        <p className="mt-6 text-center text-sm text-muted">
          {mode === "login" ? "还没有账号？" : "已经有账号？"}
          <Link
            href={`${mode === "login" ? "/register" : "/login"}?callbackURL=${encodeURIComponent(callbackURL)}`}
            className="ml-1 font-medium text-primary hover:underline"
          >
            {mode === "login" ? "立即注册" : "直接登录"}
          </Link>
        </p>
      </section>
    </main>
  );
}
