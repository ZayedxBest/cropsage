import { z } from "zod/v4";

import { DISEASE_IDS, OTHER_PLANT_IDS, type DiseaseId, type OtherPlantId } from "@/i18n/catalog";
import { STRINGS } from "@/i18n";
import { SURENESS, type FirstAnswer, type Sureness } from "./basemodel";
import { env } from "./env";
import { baseSystem, EXPERT_IDS, EXPERTS, type ExpertId, type Lang } from "./experts";
import type { CleanImage } from "./image";
import { LOOK_CROPS, seenSigns, SignsSchema, type LookCrop } from "./guide";
import { askVision } from "./llm";
import type { Trace } from "./trace";

const DiseaseEnum = z.enum(DISEASE_IDS);
const isOffList = (crop: LookCrop) => crop === "other_plant" || crop === "not_a_leaf";

/**
 * Text the farmer reads. A bare id like "tomato_early_blight" is rejected, and the model is asked again.
 * Text that runs long is cut at its last full sentence that fits, rather than throwing the whole answer away.
 */
const farmerText = (max: number) =>
  z
    .string()
    .overwrite((s) => clip(s.trim(), max))
    .refine((s) => /\s/.test(s) && !/^[a-z0-9_]+$/.test(s), "must be a sentence, not an id");

/** At most `max` characters, ending at a sentence end (English or Arabic) when one is in reach. */
function clip(text: string, max: number): string {
  if (text.length <= max) return text;
  const head = text.slice(0, max);
  const end = Math.max(...[".", "!", "?", "؟", "。"].map((p) => head.lastIndexOf(p)));
  return end >= max / 2 ? head.slice(0, end + 1) : head.slice(0, max - 1).trimEnd() + "…";
}

/*
 * Field order matters with guided JSON: free text goes last. When a required field still follows the
 * text, models that feel finished after writing it can't close the object, and many backends then let
 * them pad with whitespace until max_tokens. Measured on OpenRouter: with text last, no runaways.
 */

/** One expert's answer. The disease must come from the catalog (guided JSON enforces the enum). */
const OpinionSchema = z.object({
  crop: z.enum(LOOK_CROPS).describe("The plant this leaf comes from, judged from its shape and edges."),
  signs: SignsSchema.describe("For each sign: is it visible on this leaf?"),
  diseaseId: DiseaseEnum.describe("The disease id for that crop whose signs match best."),
  sureness: z.enum(SURENESS),
  message: farmerText(600).describe("Two or three short sentences explaining what you see and why, under 400 characters in all."),
});
type ModelOpinion = z.infer<typeof OpinionSchema>;
/** What the app gets of an opinion; the crop and signs only help the models think and talk it over. */
type ShownOpinion = Pick<ModelOpinion, "diseaseId" | "sureness" | "message"> & { offList: boolean };
const shown = (o: ModelOpinion): ShownOpinion => ({ diseaseId: o.diseaseId, sureness: o.sureness, message: o.message, offList: isOffList(o.crop) });
/** The answer as one key, so "not on our list" counts as one answer whatever disease was forced next to it. */
const answer = (o: { crop: LookCrop; diseaseId: DiseaseId }) => (isOffList(o.crop) ? "off_list" : o.diseaseId);
const said = (id: ExpertId, o: ModelOpinion) => `${EXPERTS[id].name}: ${o.diseaseId} (${o.sureness}); crop ${o.crop}; signs ${seenSigns(o.signs).join(", ") || "none"}. ${o.message}`;

/** The judge's decision. The judge doesn't vote; 'agree' is counted on the server from round 2. */
const VerdictSchema = z.object({
  crop: z
    .enum(LOOK_CROPS)
    .describe("The plant this leaf comes from. other_plant (or not_a_leaf) only when the photo clearly shows a plant that is not on the list, as most experts saw it; then the farmer is told it is not on our list."),
  plant: z
    .enum([...OTHER_PLANT_IDS, "unsure"])
    .describe("Only when crop is other_plant: which plant it is, if it is one of these; otherwise, or when the crop is on the list, unsure."),
  diseaseId: DiseaseEnum.describe("The final disease id. If the crop is other_plant or not_a_leaf, the closest one; it is not shown."),
  sureness: z.enum(SURENESS),
  score: z
    .number()
    .min(0)
    .max(10)
    .describe("How strongly the experts' reasons support the final answer, on a scale from 0 to 10 (not 0 to 1), one decimal. For example 8.4."),
  steps: z.array(farmerText(200)).length(3).describe("Exactly three short, safe things the farmer should do now."),
  decision: farmerText(600).describe("Two or three short sentences for the farmer: the final answer in words and the signs that decided it, under 400 characters in all."),
});

export type Opinion = ShownOpinion & { round: 1 | 2; changed: boolean };
/** offList: the leaf is not from a crop we know, so the app shows "Not on our list" instead of a disease. */
export type Verdict = Omit<z.infer<typeof VerdictSchema>, "crop" | "plant"> & { agree: number; voters: number; replacesFirst: boolean; offList: boolean; plant?: OtherPlantId };

export type DebateEvent =
  | { type: "opinion"; expert: ExpertId; opinion: Opinion }
  | { type: "expert_failed"; expert: ExpertId; round: 1 | 2 }
  | { type: "verdict"; verdict: Verdict }
  | { type: "error"; code: "experts" | "judge" };

const persona = (id: ExpertId, lang: Lang) => `${baseSystem(lang)}\n\nYou are ${EXPERTS[id].name}, ${EXPERTS[id].role}`;

const describeFirst = (first: FirstAnswer) =>
  first.recognized
    ? `The first quick scan said: ${first.diseaseId} (${first.sureness}).`
    : "The first quick scan could not recognize the photo.";

/**
 * Round 1: the three experts look on their own. Round 2: each reads the others' reasons and answers again.
 * Then the non-voting judge decides. Each result is yielded as soon as it is ready.
 */
export async function* debate(image: CleanImage, lang: Lang, first: FirstAnswer, trace?: Trace): AsyncGenerator<DebateEvent> {
  const mock = env.mockAi();
  const askExpert = (id: ExpertId, round: 1 | 2, prompt: string) => {
    if (!mock) return askVision(EXPERTS[id].endpoint(), id, { name: "opinion", schema: OpinionSchema, image, system: persona(id, lang), prompt }, trace);
    trace?.used(id, "mock");
    return mockOpinion(id, round, lang);
  };

  const round1 = new Map<ExpertId, ModelOpinion>();
  for await (const r of settle(
    EXPERT_IDS.map((id) => askExpert(id, 1, "Look at this leaf on your own: name the crop, answer yes or no for each sign, then give your diagnosis. Other experts are looking separately.").then((o) => ({ id, o }))),
  )) {
    if (!r.ok) {
      yield { type: "expert_failed", expert: EXPERT_IDS[r.index], round: 1 };
      continue;
    }
    round1.set(r.value.id, r.value.o);
    yield { type: "opinion", expert: r.value.id, opinion: { ...shown(r.value.o), round: 1, changed: false } };
  }
  if (round1.size < 2) {
    yield { type: "error", code: "experts" };
    return;
  }

  const transcript = [...round1].map(([id, o]) => said(id, o)).join("\n");
  const talkers = EXPERT_IDS.filter((id) => round1.has(id));
  const round2 = new Map<ExpertId, ModelOpinion>();
  for await (const r of settle(
    talkers.map((id) =>
      askExpert(
        id,
        2,
        [
          describeFirst(first),
          "Here is what each expert said in round 1:",
          transcript,
          `Your round 1 answer was: ${round1.get(id)!.diseaseId}.`,
          "Talk it over: look at the photo again, weigh the others' reasons, and give your final answer. Change your mind only if their reasons convince you; say why in your message.",
        ].join("\n"),
      ).then((o) => ({ id, o })),
    ),
  )) {
    if (!r.ok) {
      yield { type: "expert_failed", expert: talkers[r.index], round: 2 };
      continue;
    }
    const { id, o } = r.value;
    round2.set(id, o);
    // "Changed its mind" is decided here from the ids, not taken from the model.
    yield { type: "opinion", expert: id, opinion: { ...shown(o), round: 2, changed: answer(o) !== answer(round1.get(id)!) } };
  }
  if (round2.size < 2) {
    yield { type: "error", code: "experts" };
    return;
  }

  try {
    const finals = [...round2].map(([id, o]) => said(id, o)).join("\n");
    if (mock) trace?.used("judge", "mock");
    const v = mock
      ? await mockVerdict(lang)
      : await askVision(env.judge(), "judge", {
          name: "verdict",
          schema: VerdictSchema,
          image,
          system: `${baseSystem(lang)}\n\nYou are the judge. You do not vote. You read the experts' final answers and make one decision the farmer can act on. Weigh their reasons and the photo; go against most of the experts only when the photo clearly shows they are wrong.`,
          prompt: [
            describeFirst(first),
            "The experts' answers after talking it over:",
            finals,
            "Name the crop first. If the leaf is not one of the listed crops, say so with other_plant rather than forcing a disease. Then your decision says which plant you think it is and that it is not on our list, without naming a disease id; the farmer is told to show the plant to an agronomist.",
            "Decide the final answer. Score from 0 to 10 how strongly the experts' reasons support it (10 = every expert agrees for clear reasons). Explain the deciding signs in words, and give three safe steps for today.",
          ].join("\n"),
        }, trace);
    const { crop, plant, ...rest } = v;
    const offList = isOffList(crop);
    trace?.note(`verdict crop=${crop}${offList ? ` plant=${plant}` : ""}`);
    const agree = [...round2.values()].filter((o) => answer(o) === answer(v)).length;
    yield {
      type: "verdict",
      verdict: { ...rest, ...(offList && plant !== "unsure" ? { plant } : {}), offList, agree, voters: round2.size, replacesFirst: !offList && first.recognized && first.diseaseId !== v.diseaseId },
    };
  } catch (e) {
    console.error("judge failed", e);
    yield { type: "error", code: "judge" };
  }
}

type Settled<T> = { ok: true; value: T; index: number } | { ok: false; error: unknown; index: number };

/** Yield promises in the order they finish, without letting one failure stop the rest. */
async function* settle<T>(promises: Promise<T>[]): AsyncGenerator<Settled<T>> {
  const pending = new Map(
    promises.map((p, index) => [
      index,
      p.then(
        (value): Settled<T> => ({ ok: true, value, index }),
        (error): Settled<T> => ({ ok: false, error, index }),
      ),
    ]),
  );
  while (pending.size) {
    const next = await Promise.race(pending.values());
    pending.delete(next.index);
    if (!next.ok) console.error("expert failed", next.error);
    yield next;
  }
}

// ---- mock mode: replays the design's debate, in the farmer's language ----

const MOCK: Record<ExpertId, { r1: DiseaseId; m1: "m1a" | "m1b" | "m1c"; r2: DiseaseId; m2: "m2a" | "m2b" | "m2c"; sure: Sureness }> = {
  sprout: { r1: "tomato_early_blight", m1: "m1a", r2: "tomato_early_blight", m2: "m2a", sure: "fairly_sure" },
  hat: { r1: "tomato_early_blight", m1: "m1b", r2: "tomato_early_blight", m2: "m2b", sure: "fairly_sure" },
  leaf: { r1: "tomato_late_blight", m1: "m1c", r2: "tomato_early_blight", m2: "m2c", sure: "not_sure" },
};
const MOCK_SIGNS = SignsSchema.parse({
  target_rings: true, small_round_spots_pale_centre: false, tiny_dark_greasy_spots: false, large_wet_dark_patches: false,
  white_fuzzy_growth: false, velvet_mold_underneath: false, yellow_halo_around_spots: true, angular_patches_between_veins: false,
  white_powder: false, yellowing: true, holes: false, upward_curling: false,
});
const MOCK_DELAY = { sprout: 1400, hat: 1900, leaf: 2400 } as const;

async function mockOpinion(id: ExpertId, round: 1 | 2, lang: Lang): Promise<ModelOpinion> {
  await new Promise((r) => setTimeout(r, MOCK_DELAY[id]));
  const m = MOCK[id];
  const t = STRINGS[lang];
  return round === 1
    ? { crop: "tomato", signs: MOCK_SIGNS, diseaseId: m.r1, message: t[m.m1], sureness: m.sure }
    : { crop: "tomato", signs: MOCK_SIGNS, diseaseId: m.r2, message: t[m.m2], sureness: "fairly_sure" };
}

async function mockVerdict(lang: Lang): Promise<z.infer<typeof VerdictSchema>> {
  await new Promise((r) => setTimeout(r, 1200));
  const t = STRINGS[lang];
  return {
    crop: "tomato",
    plant: "unsure",
    diseaseId: "tomato_early_blight",
    sureness: "fairly_sure",
    score: 7.4,
    decision: t.judgeText,
    steps: [t.s1, t.s2, t.s3],
  };
}
