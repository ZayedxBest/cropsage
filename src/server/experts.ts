import { env, type ModelEndpoint } from "./env";
import { diagnosisGuide } from "./guide";

export type ExpertId = "sprout" | "hat" | "leaf";
export type Lang = "en" | "ar";

export const EXPERT_IDS: ExpertId[] = ["sprout", "hat", "leaf"];

type Expert = {
  /** Display name in the design (Sprout, Straw Hat, Leafy). */
  name: string;
  /** What this expert pays attention to (meet0-2 / look* in the design). */
  role: string;
  endpoint: () => ModelEndpoint;
};

/**
 * Sprout: Qwen3.8-27B, Straw Hat: Gemma 4 31B, Leafy: Nemotron 3 Nano Omni 30B-A3B (served names in .env).
 * In hosted test mode Leafy runs Nemotron 3.5 Super VL instead (see OPENROUTER_MODELS in env.ts).
 */
export const EXPERTS: Record<ExpertId, Expert> = {
  sprout: {
    name: "Sprout",
    role: "the spot detective. You zoom in on every spot, ring and hole: spot shape and size, rings inside the spots, and where on the plant the spots start.",
    endpoint: env.experts.sprout,
  },
  hat: {
    name: "Straw Hat",
    role: "the colour checker. You read the leaf's colour, edges and yellowing: yellow or brown patches, leaf edges and curling, and old leaves compared with new leaves.",
    endpoint: env.experts.hat,
  },
  leaf: {
    name: "Leafy",
    role: "the double-checker. You question every answer until the team is sure: you compare all answers, ask why every time, and change your mind if proven wrong.",
    endpoint: env.experts.leaf,
  },
};

/** Shared rules for every farmer-facing answer. */
export function baseSystem(lang: Lang) {
  const language =
    lang === "ar"
      ? "Write every text field (message, decision, steps) as full sentences in clear Modern Standard Arabic that a farmer with little schooling can follow."
      : "Write every text field (message, decision, steps) as full sentences in plain English that a farmer with little schooling can follow.";
  return [
    "You help small-scale farmers in the Gulf region check their crops from one phone photo.",
    "Answer with one disease id from the allowed list in the schema. Pick the closest one; if the leaf looks healthy, pick the healthy id for that crop.",
    diagnosisGuide(),
    language,
    "Keep sentences short. No jargon, no Latin names, no markdown. Never write a disease id in a text field; say the disease in words.",
    "Never give pesticide names, doses or mixing instructions. When spraying might help, tell the farmer to ask their agronomist or local extension office first.",
  ].join("\n");
}
