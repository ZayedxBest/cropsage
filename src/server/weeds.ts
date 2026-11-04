import { z } from "zod/v4";

import { env } from "./env";
import type { CleanImage } from "./image";
import { ModelError } from "./llm";
import type { Trace } from "./trace";

/**
 * Our own weed detection model, running as its own HTTP service.
 *
 * Contract: POST {WEEDS_MODEL_URL}/detect  { "image": "<base64 jpeg>" }
 *        -> { "detections": [{ "label": "<weed class id or null>", "score": 0..1,
 *                              "box": { "x", "y", "w", "h" } }] }   // box in 0..1 of the image
 */
const Box = z.object({ x: z.number(), y: z.number(), w: z.number(), h: z.number() });
const DetectorReply = z.object({
  detections: z
    .array(z.object({ label: z.string().regex(/^[a-z0-9_]{1,60}$/).nullable(), score: z.number().min(0).max(1), box: Box }))
    .max(200),
});

export type Weed = { label: string | null; x: number; y: number; w: number; h: number };
export type WeedScan = { weeds: Weed[] };

const MIN_SCORE = 0.35;
const MAX_WEEDS = 12;
const clamp = (v: number, max = 1) => Math.min(max, Math.max(0, v));

export async function findWeeds(image: CleanImage, trace?: Trace): Promise<WeedScan> {
  // Mocked until our detector is connected, also in hosted test mode (never a VLM for weeds).
  trace?.used("weeds", env.mockWeeds() ? "mock" : "weeds-model");
  const reply = env.mockWeeds() ? await mockDetect() : await detect(image);
  const weeds = reply.detections
    .filter((d) => d.score >= MIN_SCORE)
    .sort((a, b) => b.score - a.score)
    .slice(0, MAX_WEEDS)
    .map(({ label, box }) => {
      const x = clamp(box.x);
      const y = clamp(box.y);
      return { label, x, y, w: clamp(box.w, 1 - x), h: clamp(box.h, 1 - y) };
    })
    .filter((w) => w.w > 0.005 && w.h > 0.005)
    // top of the photo first, the order the scan beam finds them
    .sort((a, b) => a.y + a.h / 2 - (b.y + b.h / 2));
  return { weeds };
}

async function detect(image: CleanImage) {
  const key = env.weedsModelKey();
  let res: Response;
  try {
    res = await fetch(`${env.weedsModelUrl()}/detect`, {
      method: "POST",
      headers: { "Content-Type": "application/json", ...(key ? { Authorization: `Bearer ${key}` } : null) },
      body: JSON.stringify({ image: image.base64 }),
      signal: AbortSignal.timeout(env.modelTimeoutMs()),
    });
  } catch {
    throw new ModelError("Weed model unreachable", "weeds");
  }
  if (!res.ok) throw new ModelError(`Weed model returned ${res.status}`, "weeds");
  const parsed = DetectorReply.safeParse(await res.json());
  if (!parsed.success) throw new ModelError("Weed model reply didn't match the contract", "weeds");
  return parsed.data;
}

/** Mock: the design's three weeds, boxes at the same places as on the sample field photo. */
async function mockDetect(): Promise<z.infer<typeof DetectorReply>> {
  await new Promise((r) => setTimeout(r, 600));
  return {
    detections: [
      { label: null, score: 0.91, box: { x: 0.13, y: 0.16, w: 0.2, h: 0.24 } },
      { label: null, score: 0.88, box: { x: 0.56, y: 0.35, w: 0.2, h: 0.24 } },
      { label: null, score: 0.84, box: { x: 0.28, y: 0.6, w: 0.2, h: 0.24 } },
    ],
  };
}
