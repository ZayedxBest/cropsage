import type { DebateEvent } from "./debate";

/**
 * A debate runs on its own, not tied to the phone's connection: if the stream drops (a tunnel, a
 * phone switching networks, an idle timeout), the phone reconnects with the debate's id and gets the
 * events it missed, then the rest live. Nothing is asked of the models twice.
 *
 * Jobs live in this server's memory, which suits the dev server and any long-running Node host.
 * A serverless host that stops work when the response closes would need them in shared storage.
 */
type Job = {
  id: string;
  deviceId: string;
  events: DebateEvent[];
  done: boolean;
  listeners: Set<() => void>;
  finishedAt: number | null;
};

/** Every event is a line of JSON. "start" tells the phone the id to resume with; "ping" keeps idle links open. */
export type WireEvent = DebateEvent | { type: "start"; id: string } | { type: "ping" };

const KEEP_FINISHED_MS = 15 * 60_000;
const PING_MS = 5_000;

// Shared across separately bundled API routes, like the memory store.
const g = globalThis as typeof globalThis & { __cropsageDebates?: Map<string, Job> };
const jobs = (g.__cropsageDebates ??= new Map<string, Job>());

function prune() {
  const now = Date.now();
  for (const [id, job] of jobs) if (job.finishedAt && now - job.finishedAt > KEEP_FINISHED_MS) jobs.delete(id);
}

/** Start running a debate. `onDone` gets how it ended ("ok", "error:experts"…) once the last event is in. */
export function startDebateJob(deviceId: string, run: AsyncGenerator<DebateEvent>, onDone: (outcome: string) => void): Job {
  prune();
  const job: Job = { id: crypto.randomUUID(), deviceId, events: [], done: false, listeners: new Set(), finishedAt: null };
  jobs.set(job.id, job);
  const push = (e: DebateEvent) => {
    job.events.push(e);
    job.listeners.forEach((l) => l());
  };
  (async () => {
    let outcome = "ok";
    try {
      for await (const e of run) {
        if (e.type === "error") outcome = `error:${e.code}`;
        push(e);
      }
    } catch (e) {
      console.error("debate failed", e);
      outcome = "error:experts";
      push({ type: "error", code: "experts" });
    } finally {
      job.done = true;
      job.finishedAt = Date.now();
      job.listeners.forEach((l) => l());
      onDone(outcome);
    }
  })();
  return job;
}

/** The phone's own debate, or null if it never existed, belongs to another phone, or has expired. */
export function findDebateJob(id: string, deviceId: string): Job | null {
  prune();
  const job = jobs.get(id);
  return job && job.deviceId === deviceId ? job : null;
}

/** Newline-delimited JSON: "start", the events after `after`, live events as they come, pings in between. */
export function streamDebateJob(job: Job, after: number, onClose?: () => void): ReadableStream<Uint8Array> {
  const encoder = new TextEncoder();
  let closed = false;
  let sent = Math.max(0, Math.min(after, job.events.length));
  let ping: ReturnType<typeof setInterval> | undefined;
  let listener: (() => void) | undefined;

  const stop = () => {
    if (closed) return;
    closed = true;
    clearInterval(ping);
    if (listener) job.listeners.delete(listener);
    onClose?.();
  };

  return new ReadableStream<Uint8Array>({
    start(controller) {
      // Writing to a stream the phone already closed must never throw into the debate.
      const send = (e: WireEvent) => {
        if (closed) return;
        try {
          controller.enqueue(encoder.encode(JSON.stringify(e) + "\n"));
        } catch {
          stop();
        }
      };
      const flush = () => {
        while (sent < job.events.length) send(job.events[sent++]);
        if (job.done && !closed) {
          stop();
          try {
            controller.close();
          } catch {}
        }
      };
      send({ type: "start", id: job.id });
      listener = flush;
      job.listeners.add(listener);
      ping = setInterval(() => send({ type: "ping" }), PING_MS);
      flush();
    },
    cancel() {
      // The phone went away; the debate keeps running for when it comes back.
      stop();
    },
  });
}
