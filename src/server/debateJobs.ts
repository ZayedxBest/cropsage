import { runTask } from "expo-server";

import type { DebateEvent } from "./debate";
import { env } from "./env";
import { getStore } from "./store";

/**
 * A debate runs on its own, not tied to the phone's connection: if the stream drops (a tunnel, a
 * phone switching networks, an idle timeout), the phone reconnects with the debate's id and gets the
 * events it missed, then the rest live. Nothing is asked of the models twice.
 *
 * Progress is saved to the store after every event, because on EAS Hosting a reconnect can reach a
 * different server instance from the one running the debate. `runTask` keeps the run alive after
 * the phone disconnects; the host still limits how long that lasts, so a debate that goes quiet is
 * treated as lost rather than followed forever.
 */

/** Every event is a line of JSON. "start" tells the phone the id to resume with; "ping" keeps idle links open. */
export type WireEvent = DebateEvent | { type: "start"; id: string } | { type: "ping" };

const KEEP_MS = 15 * 60_000;
const PING_MS = 5_000;
const POLL_MS = 1_500;

/** Longest quiet spell in a healthy debate: one model attempt and its retry, plus a margin. */
const quietLimitMs = () => env.modelTimeoutMs() * 2 + 30_000;

const lines = new TextEncoder();
const wire = (e: WireEvent) => lines.encode(JSON.stringify(e) + "\n");

/** Start running a debate and stream it. `onDone` gets how it ended ("ok", "error:experts"…) once the last event is in. */
export function startDebateJob(deviceId: string, run: AsyncGenerator<DebateEvent>, onDone: (outcome: string) => void): ReadableStream<Uint8Array> {
  const id = crypto.randomUUID();
  const store = getStore();
  const events: DebateEvent[] = [];
  let done = false;
  let wake: (() => void) | null = null;

  /** A failed save must not stop the debate: the next save carries every event so far. */
  const save = () => store.saveDebate({ id, deviceId, events, done }).catch((e) => console.error("debate save failed", e));
  const push = async (e: DebateEvent) => {
    events.push(e);
    await save();
    wake?.();
  };

  runTask(async () => {
    let outcome = "ok";
    await save();
    await store.pruneDebates(new Date(Date.now() - KEEP_MS)).catch((e) => console.error("debate prune failed", e));
    try {
      for await (const e of run) {
        if (e.type === "error") outcome = `error:${e.code}`;
        await push(e);
      }
    } catch (e) {
      console.error("debate failed", e);
      outcome = "error:experts";
      await push({ type: "error", code: "experts" });
    } finally {
      done = true;
      await save();
      wake?.();
      onDone(outcome);
    }
  });

  let closed = false;
  return new ReadableStream<Uint8Array>({
    async start(controller) {
      // Writing to a stream the phone already closed must never throw into the debate.
      const send = (e: WireEvent) => {
        if (closed) return;
        try {
          controller.enqueue(wire(e));
        } catch {
          closed = true;
        }
      };
      send({ type: "start", id });
      const ping = setInterval(() => send({ type: "ping" }), PING_MS);
      let sent = 0;
      for (;;) {
        while (sent < events.length) send(events[sent++]);
        if (done || closed) break;
        await new Promise<void>((r) => (wake = r));
      }
      clearInterval(ping);
      if (!closed) {
        closed = true;
        controller.close();
      }
    },
    cancel() {
      // The phone went away; the debate keeps running for when it comes back.
      closed = true;
      wake?.();
    },
  });
}

/** Whether this phone can reconnect: false if the debate never existed, belongs to another phone, expired or was lost. */
export async function canResumeDebate(id: string, deviceId: string): Promise<boolean> {
  const job = await getStore().getDebate(id);
  if (!job || job.deviceId !== deviceId) return false;
  const age = Date.now() - job.updatedAt;
  return job.done ? age < KEEP_MS : age < quietLimitMs();
}

/** The events after `after`, then new ones as they are saved, until the debate ends or goes quiet. */
export function resumeDebateJob(id: string, after: number, onClose: () => void): ReadableStream<Uint8Array> {
  const store = getStore();
  let closed = false;
  return new ReadableStream<Uint8Array>({
    async start(controller) {
      const send = (e: WireEvent) => {
        if (!closed) controller.enqueue(wire(e));
      };
      let sent = Math.max(0, after);
      let lastPing = Date.now();
      try {
        send({ type: "start", id });
        while (!closed) {
          const job = await store.getDebate(id);
          if (!job) break;
          while (sent < job.events.length) send(job.events[sent++] as DebateEvent);
          if (job.done) break;
          if (Date.now() - job.updatedAt > quietLimitMs()) {
            send({ type: "error", code: "experts" });
            break;
          }
          if (Date.now() - lastPing >= PING_MS) {
            send({ type: "ping" });
            lastPing = Date.now();
          }
          await new Promise((r) => setTimeout(r, POLL_MS));
        }
      } catch (e) {
        // Ending the stream early is safe: the phone reconnects if the verdict has not arrived.
        console.error("debate resume failed", e);
      }
      onClose();
      if (!closed) {
        closed = true;
        try {
          controller.close();
        } catch {}
      }
    },
    cancel() {
      closed = true;
    },
  });
}
