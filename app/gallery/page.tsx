import type { Metadata } from "next";
import { Suspense } from "react";
import { connection } from "next/server";
import { GalleryClient } from "@/components/gallery/gallery-client";
import { listPublicApps } from "@/lib/published-apps";

export const metadata: Metadata = {
  title: "应用广场 · Forge",
  description: "发现并体验由 AI 创作的应用 Demo。",
};

async function GalleryData() {
  await connection();
  const cloudApps = await listPublicApps();
  return <GalleryClient cloudApps={cloudApps} />;
}

export default function GalleryPage() {
  return (
    <Suspense
      fallback={
        <div className="grid min-h-screen place-items-center text-sm text-muted">
          正在加载应用广场…
        </div>
      }
    >
      <GalleryData />
    </Suspense>
  );
}
