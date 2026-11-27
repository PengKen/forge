import { z } from "zod";
import { startJob, stopJob, streamJob } from "@/lib/generation-jobs";
import { REVIEW_DIMENSIONS, type GenerateRequest } from "@/lib/generation-types";

const laneNumber = z.number().int().min(1).max(3);
const dimensionMap = <T extends z.ZodType>(value: T) =>
  z.partialRecord(z.enum(REVIEW_DIMENSIONS), value);

const fusionSchema = z
  .object({
    baseLane: laneNumber,
    picks: dimensionMap(laneNumber),
    sources: z
      .array(
        z.object({
          lane: laneNumber,
          style: z.string().max(20),
          html: z.string().min(1).max(500_000),
          review: z.object({
            pass: z.boolean(),
            score: z.number().min(0).max(100),
            issues: z.array(z.string().max(500)).max(20),
            summary: z.string().max(1000),
            dimensions: dimensionMap(z.number().min(0).max(100)).optional(),
            highlights: dimensionMap(z.string().max(500)).optional(),
          }),
        }),
      )
      .min(2)
      .max(3),
  })
  .refine(
    (fusion) => {
      const lanes = new Set(fusion.sources.map((source) => source.lane));
      return (
        lanes.size === fusion.sources.length &&
        lanes.has(fusion.baseLane) &&
        Object.values(fusion.picks).every((lane) => lanes.has(lane))
      );
    },
    "融合引用了不存在的方案",
  );

export async function POST(request: Request) {
  let payload: GenerateRequest;
  try {
    payload = (await request.json()) as GenerateRequest;
  } catch {
    return Response.json({ error: "请求体必须是合法 JSON" }, { status: 400 });
  }

  if (!payload.prompt?.trim()) {
    return Response.json({ error: "prompt 不能为空" }, { status: 400 });
  }

  if (payload.fusion !== undefined) {
    const parsed = fusionSchema.safeParse(payload.fusion);
    if (!parsed.success) {
      return Response.json(
        { error: parsed.error.issues[0]?.message || "融合请求不合法" },
        { status: 400 },
      );
    }
    payload = { ...payload, fusion: parsed.data };
  }

  const id = startJob(payload);
  return streamJob(id, 0, request.signal)!;
}

export function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const id = searchParams.get("job") || "";
  const from = Number(searchParams.get("from")) || 0;
  return (
    streamJob(id, from, request.signal) ||
    Response.json({ error: "生成任务不存在或已过期" }, { status: 404 })
  );
}

export function DELETE(request: Request) {
  const id = new URL(request.url).searchParams.get("job");
  if (id) stopJob(id);
  return new Response(null, { status: 204 });
}
