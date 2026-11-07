import { z } from "zod/v4";

import { DISEASE_IDS, DISEASES, isDiseaseId, isHealthy, type DiseaseId } from "@/i18n/catalog";
import { env } from "./env";
import { EXPERTS } from "./experts";
import { diagnosisGuide, LOOK_CROPS, seenSigns, SignsSchema } from "./guide";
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
  trace?.note(`first: ${reply.classId} ${reply.confidence}`);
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
// The model names the crop and ticks the signs it sees before it picks a disease, so it looks before
// it decides; with the disease first it guessed early blight for almost every spotted leaf.
const TemporaryReply = z.object({
  crop: z.enum(LOOK_CROPS).describe("The plant this leaf comes from, judged from its shape and edges. other_plant for any other plant; not_a_leaf if no leaf is visible."),
  signs: SignsSchema.describe("For each sign: is it visible on this leaf?"),
  diseaseId: z.enum(DISEASE_IDS).describe("The disease id for that crop whose signs match best."),
  sureness: z.enum(SURENESS).describe("sure: the signs clearly match; fairly_sure: they mostly match; not_sure: several diseases could fit."),
});

/** A vision LLM's 0-1 number is not calibrated, so it gives a word and the word maps to a confidence. */
const TEMP_CONFIDENCE = { sure: 0.9, fairly_sure: 0.7, not_sure: 0.45 } as const;

async function temporaryExpertClassify(image: CleanImage, trace?: Trace): Promise<z.infer<typeof BaseModelReply>> {
  const r = await askVision(
    EXPERTS.sprout.endpoint(),
    "base(temp)",
    {
      name: "first_answer",
      schema: TemporaryReply,
      image,
      system: `You check one phone photo of a crop leaf for disease.\n\n${diagnosisGuide()}`,
      prompt: "Name the crop, answer yes or no for each sign, then pick the disease id that fits best and say how sure you are.",
    },
    trace,
  );
  trace?.note(`crop=${r.crop} signs=${seenSigns(r.signs).join(",") || "none"}`);
  // Not one of our crops, or no leaf at all: "We couldn't recognize this."
  if (r.crop === "other_plant" || r.crop === "not_a_leaf") return { classId: "unknown", confidence: 0 };
  // A disease of a different crop than the one it saw: keep the answer but never sound sure.
  const sureness = DISEASES[r.diseaseId].crop === r.crop ? r.sureness : "not_sure";
  return { classId: r.diseaseId, confidence: TEMP_CONFIDENCE[sureness] };
}

/** Mock: the design's first answer, late blight on tomato, not sure yet. */
async function mockClassify(trace?: Trace): Promise<z.infer<typeof BaseModelReply>> {
  trace?.used("base", "mock");
  await new Promise((r) => setTimeout(r, 600));
  const id: DiseaseId = "tomato_late_blight";
  return { classId: DISEASE_IDS.includes(id) ? id : DISEASE_IDS[0], confidence: 0.48 };
}
