import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PublicAppClient } from "@/components/gallery/public-app-client";
import { getPublicAppBySlug } from "@/lib/published-apps";

export const metadata: Metadata = {
  title: "公开应用 · Forge",
  description: "体验由 Forge AI 团队创作并公开发布的应用。",
};

export const instant = false;

export default async function PublicAppPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const app = await getPublicAppBySlug(slug);
  if (!app) notFound();
  return <PublicAppClient app={app} />;
}
