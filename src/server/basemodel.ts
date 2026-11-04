import { z } from "zod/v4";

import { DISEASE_IDS, isDiseaseId, isHealthy, type DiseaseId } from "@/i18n/catalog";
import { env } from "./env";
import { EXPERTS } from "./experts";
import type { CleanImage } from "./image";
import { askVision, ModelError } from "./llm";
import type { Trace } from "./trace";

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

export async function firstAnswer(image: CleanImage, trace?: Trace): Promise<FirstAnswer> {
  const reply = env.mockAi()
    ? await mockClassify(trace)
    : env.firstAnswerFromExpert()
      ? await temporaryExpertClassify(image, trace)
      : await classify(image, trace);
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

async function classify(image: CleanImage, trace?: Trace) {
  trace?.used("base", "base-model");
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

// ---------------------------------------------------------------------------------------------
// TEMPORARY: until our base model is trained, hosted test mode asks Sprout's model (Qwen3.8-27B)
// for the first answer. A vision LLM's self-reported confidence is not calibrated like the base
// model's, so the sureness it produces is only a rough stand-in. Delete this once BASE_MODEL_URL
// points at the real service (env.firstAnswerFromExpert() is then false).
// ---------------------------------------------------------------------------------------------
const TemporaryReply = z.object({
  classId: z.enum([...DISEASE_IDS, "unknown"]).describe("The closest disease id, or 'unknown' if this is not a leaf of a listed crop."),
  confidence: z.number().min(0).max(1).describe("How sure you are, from 0 to 1."),
});

async function temporaryExpertClassify(image: CleanImage, trace?: Trace) {
  return askVision(
    EXPERTS.sprout.endpoint(),
    "base(temp)",
    {
      name: "first_answer",
      schema: TemporaryReply,
      image,
      system: "You classify one photo of a crop leaf into one disease id from the allowed list, or 'unknown'. Be honest about how sure you are.",
      prompt: "Which disease id fits this leaf best, and how sure are you?",
    },
    trace,
  );
}

/** Mock: the design's first answer, late blight on tomato, not sure yet. */
async function mockClassify(trace?: Trace): Promise<z.infer<typeof BaseModelReply>> {
  trace?.used("base", "mock");
  await new Promise((r) => setTimeout(r, 600));
  const id: DiseaseId = "tomato_late_blight";
  return { classId: DISEASE_IDS.includes(id) ? id : DISEASE_IDS[0], confidence: 0.48 };
}
