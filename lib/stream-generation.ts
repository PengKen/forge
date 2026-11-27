import { withBasePath } from "./base-path";
import type { GenerateRequest, GenerationEvent } from "./generation-types";

export async function streamGeneration(
  body: GenerateRequest,
  onEvent: (event: GenerationEvent) => void,
  signal: AbortSignal,
) {
  const response = await fetch(withBasePath("/api/generate"), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    signal,
  });
  if (!response.ok || !response.body) throw new Error(`请求失败 (${response.status})`);

  let jobId: string | undefined;
  // Jobs outlive the request, so an abort here must cancel the server job explicitly.
  const cancel = () => {
    if (jobId) {
      void fetch(withBasePath(`/api/generate?job=${encodeURIComponent(jobId)}`), {
        method: "DELETE",
      }).catch(() => undefined);
    }
  };
  signal.addEventListener("abort", cancel, { once: true });

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const chunks = buffer.split("\n\n");
    buffer = chunks.pop() || "";
    for (const chunk of chunks) {
      const line = chunk.split("\n").find((item) => item.startsWith("data:"));
      if (!line) continue;
      const event = JSON.parse(line.slice(5).trim()) as GenerationEvent;
      if (event.type === "job") jobId = event.id;
      else onEvent(event);
    }
  }
  signal.removeEventListener("abort", cancel);
}
