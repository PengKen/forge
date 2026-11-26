import { z } from "zod";
import { requireUser } from "@/lib/current-user";
import { listPublicApps, publishApp } from "@/lib/published-apps";
import { consumeRateLimit } from "@/lib/rate-limit";
import { withBasePath } from "@/lib/base-path";

const publishSchema = z.object({
  sourceProjectId: z.string().min(1).max(64),
  title: z.string().trim().min(1).max(120),
  description: z.string().trim().min(1).max(500),
  category: z.enum(["效率工具", "生活方式", "创意互动"]),
  html: z
    .string()
    .min(1)
    .max(1_000_000)
    .refine((value) => /<!doctype|<html/i.test(value), "必须是完整 HTML"),
});

export async function GET() {
  const apps = await listPublicApps();
  return Response.json({ apps });
}

export async function POST(request: Request) {
  try {
    const currentUser = await requireUser(request.headers);
    if (!consumeRateLimit(`publish:${currentUser.id}`)) {
      return Response.json({ error: "发布过于频繁，请稍后再试" }, { status: 429 });
    }

    const parsed = publishSchema.safeParse(await request.json());
    if (!parsed.success) {
      return Response.json(
        { error: parsed.error.issues[0]?.message || "发布信息不合法" },
        { status: 400 },
      );
    }

    const result = await publishApp(currentUser.id, parsed.data);
    return Response.json({
      ...result,
      shareUrl: withBasePath(`/p/${result.slug}`),
    });
  } catch (error) {
    if (error instanceof Error && error.message === "UNAUTHORIZED") {
      return Response.json({ error: "请先登录" }, { status: 401 });
    }
    return Response.json({ error: "发布失败，请稍后重试" }, { status: 500 });
  }
}
