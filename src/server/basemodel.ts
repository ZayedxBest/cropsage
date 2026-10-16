import { z } from "zod/v4";

import { DISEASE_IDS, isDiseaseId, isHealthy, type DiseaseId } from "@/i18n/catalog";
import { env } from "./env";
import type { CleanImage } from "./image";
import { ModelError } from "./llm";

/**
 * The first-answer service: our own classifier (DINOv2 + DINOv3 + CLIP features fused, prototype head
 * on the catalog classes), running as its own small HTTP service.
 *
 * Contract: POST {BASE_MODEL_URL}/classify  { "image": "<base64 jpeg>" }
 *        -> { "classId": "<catalog id or 'unknown'>", "confidence": 0..1 }
 */
const BaseModelReply = z.object({
  classId: z.string().max(80),
  confidence: z.number().min(0).max(1),
});

export type Sureness = "not_sure" | "fairly_sure" | "sure";
export const SURENESS = ["not_sure", "fairly_sure", "sure"] as const;

export type FirstAnswer =
  | { recognized: false }
  | { recognized: true; diseaseId: DiseaseId; healthy: boolean; confidence: number; sureness: Sureness };

/** Below this the photo is treated as "not recognized" (not a leaf, or not a class we know). */
const MIN_CONFIDENCE = 0.3;

export const surenessFor = (confidence: number): Sureness => (confidence >= 0.85 ? "sure" : confidence >= 0.6 ? "fairly_sure" : "not_sure");

export async function firstAnswer(image: CleanImage): Promise<FirstAnswer> {
  const reply = env.mockAi() ? await mockClassify() : await classify(image);
  // Only answers on the known disease list ever reach the app.
  if (!isDiseaseId(reply.classId) || reply.confidence < MIN_CONFIDENCE) return { recognized: false };
  return {
    recognized: true,
    diseaseId: reply.classId,
    healthy: isHealthy(reply.classId),
    confidence: Math.round(reply.confidence * 100) / 100,
    sureness: surenessFor(reply.confidence),
  };
}

async function classify(image: CleanImage) {
  const key = env.baseModelKey();
  let res: Response;
  try {
    res = await fetch(`${env.baseModelUrl()}/classify`, {
      method: "POST",
      headers: { "Content-Type": "application/json", ...(key ? { Authorization: `Bearer ${key}` } : null) },
      body: JSON.stringify({ image: image.base64 }),
      signal: AbortSignal.timeout(env.modelTimeoutMs()),
    });
  } catch {
    throw new ModelError("Base model unreachable", "base");
  }
  if (!res.ok) throw new ModelError(`Base model returned ${res.status}`, "base");
  const parsed = BaseModelReply.safeParse(await res.json());
  if (!parsed.success) throw new ModelError("Base model reply didn't match the contract", "base");
  return parsed.data;
}

/** Mock: the design's first answer, late blight on tomato, not sure yet. */
async function mockClassify(): Promise<z.infer<typeof BaseModelReply>> {
  await new Promise((r) => setTimeout(r, 600));
  const id: DiseaseId = "tomato_late_blight";
  return { classId: DISEASE_IDS.includes(id) ? id : DISEASE_IDS[0], confidence: 0.48 };
}
