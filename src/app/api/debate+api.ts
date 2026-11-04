import { z } from "zod/v4";

import { DISEASE_IDS } from "@/i18n/catalog";
import { meter, requireDevice } from "@/server/auth";
import { debate } from "@/server/debate";
import { handle, ImageInput, LangInput, readJson } from "@/server/http";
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

/**
 * POST /api/debate: the three-expert second opinion and the judge's decision.
 * Streams newline-delimited JSON events as each one is ready.
 */
export const POST = handle(async (request, trace) => {
  const deviceId = await requireDevice(request);
  const body = await readJson(request, Body);
  const image = cleanImage(body.image);
  await meter(deviceId, "debate");

  const encoder = new TextEncoder();
  // The log line is written when the debate ends, with how it ended as its status.
  const done = trace.defer();
  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      let outcome = "200";
      try {
        for await (const event of debate(image, body.lang, body.first, trace)) {
          if (event.type === "error") outcome = `200 error:${event.code}`;
          controller.enqueue(encoder.encode(JSON.stringify(event) + "\n"));
        }
      } catch (e) {
        console.error(e);
        outcome = "200 error:experts";
        controller.enqueue(encoder.encode(JSON.stringify({ type: "error", code: "experts" }) + "\n"));
      } finally {
        controller.close();
        done(outcome);
      }
    },
  });
  return new Response(stream, { headers: { "Content-Type": "application/x-ndjson; charset=utf-8", "Cache-Control": "no-store" } });
});
