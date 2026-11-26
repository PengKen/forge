import type { Metadata } from "next";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import { MyAppsClient } from "@/components/gallery/my-apps-client";
import { getCurrentUser } from "@/lib/current-user";
import { listOwnedApps } from "@/lib/published-apps";

export const metadata: Metadata = {
  title: "我的发布 · Forge",
};

async function MyAppsData() {
  const currentUser = await getCurrentUser();
  if (!currentUser) {
    redirect("/login?callbackURL=/my/apps");
  }
  const apps = await listOwnedApps(currentUser.id);
  return <MyAppsClient initialApps={apps} />;
}

export default function MyAppsPage() {
  return (
    <Suspense
      fallback={
        <div className="grid min-h-screen place-items-center text-sm text-muted">
          正在加载作品…
        </div>
      }
    >
      <MyAppsData />
    </Suspense>
  );
}
