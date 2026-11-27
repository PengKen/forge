import { runGeneration } from "@/lib/ai-pipeline";
import { createId } from "@/lib/create-id";
import type { GenerateRequest, GenerationEvent } from "@/lib/generation-types";

type Job = {
  id: string;
  events: GenerationEvent[];
  done: boolean;
  controller: AbortController;
  listeners: Set<() => void>;
};

const KEEP_FINISHED_MS = 15 * 60 * 1000;
const MAX_RUNNING_MS = 60 * 60 * 1000;
const encoder = new TextEncoder();

// Jobs live in process memory so a page reload can reattach to a running generation.
// The global keeps them across dev hot reloads; a multi-instance deployment would need shared storage.
const globalJobs = globalThis as typeof globalThis & { __forgeJobs?: Map<string, Job> };
const jobs = (globalJobs.__forgeJobs ??= new Map<string, Job>());

export function startJob(payload: GenerateRequest) {
  const job: Job = {
    id: createId(),
    events: [],
    done: false,
    controller: new AbortController(),
    listeners: new Set(),
  };
  jobs.set(job.id, job);

  const notify = () => job.listeners.forEach((listener) => listener());
  const emit = (event: GenerationEvent) => {
    if (job.done) return;
    job.events.push(event);
    notify();
  };
  const finish = () => {
    if (job.done) return;
    job.events.push({ type: "done" });
    job.done = true;
    notify();
    clearTimeout(limit);
    setTimeout(() => jobs.delete(job.id), KEEP_FINISHED_MS);
  };
  const limit = setTimeout(() => job.controller.abort(), MAX_RUNNING_MS);

  void runGeneration(payload, emit, job.controller.signal)
    .catch((error: unknown) => {
      if (job.controller.signal.aborted) return;
      emit({
        type: "error",
        message: error instanceof Error ? error.message : "生成过程发生未知错误",
      });
    })
    .finally(finish);

  return job.id;
}

export function stopJob(id: string) {
  jobs.get(id)?.controller.abort();
}

export function streamJob(id: string, from: number, signal: AbortSignal) {
  const job = jobs.get(id);
  if (!job) return null;

  let cursor = Math.max(0, from);
  let listener: (() => void) | undefined;
  const detach = () => {
    if (listener) job.listeners.delete(listener);
    listener = undefined;
  };

  const stream = new ReadableStream({
    start(controller) {
      const send = (data: unknown) =>
        controller.enqueue(encoder.encode(`data: ${JSON.stringify(data)}\n\n`));
      send({ type: "job", id: job.id });

      const flush = () => {
        while (cursor < job.events.length) send(job.events[cursor++]);
        if (job.done) {
          detach();
          controller.close();
        }
      };
      listener = flush;
      job.listeners.add(listener);
      signal.addEventListener(
        "abort",
        () => {
          if (!listener) return;
          detach();
          try {
            controller.close();
          } catch {
            // The client already tore down the stream.
          }
        },
        { once: true },
      );
      flush();
    },
    cancel: detach,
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
