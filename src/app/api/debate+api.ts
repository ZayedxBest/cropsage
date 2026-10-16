import { z } from "zod/v4";

import { requireDevice } from "@/server/auth";
import { debate } from "@/server/debate";
import { FirstAnswerSchema } from "@/server/diagnose";
import { errorResponse, ImageInput, LangInput, readJson, toImage } from "@/server/http";

const Body = z.object({ image: ImageInput, lang: LangInput, first: FirstAnswerSchema });

/**
 * POST /api/debate: the three-expert second opinion.
 * Streams newline-delimited JSON events (round1 ×3, round2 ×3, judge) as each one is ready.
 */
export async function POST(request: Request) {
  let body: z.infer<typeof Body>;
  try {
    await requireDevice(request);
    body = await readJson(request, Body);
  } catch (e) {
    return errorResponse(e);
  }

  const encoder = new TextEncoder();
  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      try {
        for await (const event of debate(toImage(body.image), body.lang, body.first)) {
          controller.enqueue(encoder.encode(JSON.stringify(event) + "\n"));
        }
      } catch (e) {
        console.error(e);
        controller.enqueue(encoder.encode(JSON.stringify({ type: "error", message: "Something went wrong" }) + "\n"));
      } finally {
        controller.close();
      }
    },
  });
  return new Response(stream, { headers: { "Content-Type": "application/x-ndjson; charset=utf-8", "Cache-Control": "no-store" } });
}
