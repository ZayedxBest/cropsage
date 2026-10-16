import { env } from "./env";
import { askClaude } from "./providers/anthropic";
import { askGemini } from "./providers/gemini";
import { askGPT } from "./providers/openai";
import type { VisionProvider, VisionRequest } from "./providers/types";

export type ExpertId = "sprout" | "hat" | "leaf";
export type Lang = "en" | "ar";

export const EXPERT_IDS: ExpertId[] = ["sprout", "hat", "leaf"];

type Expert = {
  /** Display name in the design (Sprout, Straw Hat, Leafy). */
  name: string;
  /** What this expert pays attention to (meet0-2 / look* in the design). */
  role: string;
  provider: VisionProvider;
  model: () => string;
};

export const EXPERTS: Record<ExpertId, Expert> = {
  sprout: {
    name: "Sprout",
    role: "the spot detective. You zoom in on every spot, ring and hole: spot shape and size, rings inside the spots, and where on the plant the spots start.",
    provider: askClaude,
    model: env.models.sprout,
  },
  hat: {
    name: "Straw Hat",
    role: "the colour checker. You read the leaf's colour, edges and yellowing: yellow or brown patches, leaf edges and curling, and old leaves compared with new leaves.",
    provider: askGemini,
    model: env.models.hat,
  },
  leaf: {
    name: "Leafy",
    role: "the double-checker. You question every answer until the team is sure: you compare all answers, ask why every time, and change your mind if proven wrong.",
    provider: askGPT,
    model: env.models.leaf,
  },
};

export function ask<T>(id: ExpertId, req: VisionRequest<T>): Promise<T> {
  const e = EXPERTS[id];
  return e.provider(e.model(), req);
}

/** Shared rules for every farmer-facing answer. */
export function baseSystem(lang: Lang) {
  const language =
    lang === "ar"
      ? "Write every text field in clear Modern Standard Arabic that a farmer with little schooling can follow. Use the common Arabic names of crops, diseases and weeds."
      : "Write every text field in plain English that a farmer with little schooling can follow. Use common names, not Latin names.";
  return [
    "You help small-scale farmers in the Gulf region check their crops from one phone photo.",
    language,
    "Keep sentences short. No jargon, no Latin names, no markdown.",
    "Be honest about uncertainty: if the photo is blurry, too far away, or not a plant, say so in the fields provided rather than guessing.",
    "Never give pesticide names, doses or mixing instructions. When spraying might help, tell the farmer to ask their agronomist or local extension office first.",
  ].join("\n");
}
