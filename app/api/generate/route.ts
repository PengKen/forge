import { runGeneration } from "@/lib/ai-pipeline";
import type { GenerateRequest, GenerationEvent } from "@/lib/generation-types";

const encoder = new TextEncoder();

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

  const stream = new ReadableStream({
    start(controller) {
      let closed = false;
      const emit = (event: GenerationEvent) => {
        if (!closed) controller.enqueue(encoder.encode(`data: ${JSON.stringify(event)}\n\n`));
      };

      request.signal.addEventListener(
        "abort",
        () => {
          if (!closed) {
            closed = true;
            controller.close();
          }
        },
        { once: true },
      );

      void runGeneration(payload, emit, request.signal)
        .then(() => {
          if (!closed) {
            emit({ type: "done" });
            closed = true;
            controller.close();
          }
        })
        .catch((error: unknown) => {
          if (closed || request.signal.aborted) return;
          emit({
            type: "error",
            message: error instanceof Error ? error.message : "生成过程发生未知错误",
          });
          emit({ type: "done" });
          closed = true;
          controller.close();
        });
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no",
    },
  });
}
