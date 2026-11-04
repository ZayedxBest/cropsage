import { z } from "zod/v4";

import { DISEASE_IDS } from "@/i18n/catalog";
import { meter, requireDevice } from "@/server/auth";
import { debate } from "@/server/debate";
import { findDebateJob, startDebateJob, streamDebateJob } from "@/server/debateJobs";
import { handle, HttpError, ImageInput, LangInput, readJson } from "@/server/http";
import { cleanImage } from "@/server/image";

const First = z.union([
  z.object({ recognized: z.literal(false) }),
  z.object({
    recognized: z.literal(true),
    diseaseId: z.enum(DISEASE_IDS),
    healthy: z.boolean(),
    confidence: z.number().min(0).max(1),
    sureness: z.enum(["not_sure", "fairly_sure", "sure"]),
  }),
]);
const Body = z.object({ image: ImageInput, lang: LangInput, first: First });

const NDJSON = { "Content-Type": "application/x-ndjson; charset=utf-8", "Cache-Control": "no-store" };

/**
 * POST /api/debate: start the three-expert second opinion and the judge's decision.
 * Streams newline-delimited JSON events as each one is ready, starting with the debate's id.
 */
export const POST = handle(async (request, trace) => {
  const deviceId = await requireDevice(request);
  const body = await readJson(request, Body);
  const image = cleanImage(body.image);
  await meter(deviceId, "debate");

  // The log line is written when the debate ends (not when this stream does), with how it ended.
  const done = trace.defer();
  const job = startDebateJob(deviceId, debate(image, body.lang, body.first, trace), (outcome) => done(outcome === "ok" ? 200 : `200 ${outcome}`));
  return new Response(streamDebateJob(job, 0), { headers: NDJSON });
});

/**
 * GET /api/debate?id=…&after=n: reconnect to a running or finished debate after the stream dropped.
 * Replays the events after the first n, then follows live. Not metered: nothing runs again.
 */
export const GET = handle(async (request, trace) => {
  const deviceId = await requireDevice(request);
  const params = new URL(request.url).searchParams;
  const job = findDebateJob(params.get("id") ?? "", deviceId);
  if (!job) throw new HttpError(404, "That debate is no longer available", "debate_gone");
  const after = Math.max(0, Number(params.get("after")) || 0);
  const done = trace.defer();
  return new Response(
    streamDebateJob(job, after, () => done(`200 resumed after ${after}`)),
    { headers: NDJSON },
  );
});
