import { z } from "zod/v4";

import { DISEASE_IDS, type DiseaseId } from "@/i18n/catalog";
import { STRINGS } from "@/i18n";
import { SURENESS, type FirstAnswer, type Sureness } from "./basemodel";
import { env } from "./env";
import { baseSystem, EXPERT_IDS, EXPERTS, type ExpertId, type Lang } from "./experts";
import type { CleanImage } from "./image";
import { askVision } from "./llm";

const DiseaseEnum = z.enum(DISEASE_IDS);

/** One expert's answer in round 1. The disease must come from the catalog (guided JSON enforces the enum). */
const OpinionSchema = z.object({
  diseaseId: DiseaseEnum.describe("The disease id you think fits best."),
  message: z.string().max(600).describe("Two or three short sentences explaining what you see and why."),
  sureness: z.enum(SURENESS),
});
type ModelOpinion = z.infer<typeof OpinionSchema>;

/** The judge's decision. The judge doesn't vote; 'agree' is counted on the server from round 2. */
const VerdictSchema = z.object({
  diseaseId: DiseaseEnum.describe("The final disease id."),
  sureness: z.enum(SURENESS),
  score: z.number().min(0).max(10).describe("How strongly the experts' reasons support the final answer, 0 to 10, one decimal."),
  decision: z.string().max(600).describe("Two or three short sentences: the final answer and the signs that decided it."),
  steps: z.array(z.string().max(200)).length(3).describe("Exactly three short, safe things the farmer should do now."),
});

export type Opinion = ModelOpinion & { round: 1 | 2; changed: boolean };
export type Verdict = z.infer<typeof VerdictSchema> & { agree: number; voters: number; replacesFirst: boolean };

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
export async function* debate(image: CleanImage, lang: Lang, first: FirstAnswer): AsyncGenerator<DebateEvent> {
  const mock = env.mockAi();
  const askExpert = (id: ExpertId, round: 1 | 2, prompt: string) =>
    mock
      ? mockOpinion(id, round, lang)
      : askVision(EXPERTS[id].endpoint(), id, { name: "opinion", schema: OpinionSchema, image, system: persona(id, lang), prompt });

  const round1 = new Map<ExpertId, ModelOpinion>();
  for await (const r of settle(
    EXPERT_IDS.map((id) => askExpert(id, 1, "Look at this leaf on your own and give your diagnosis. Other experts are looking separately.").then((o) => ({ id, o }))),
  )) {
    if (!r.ok) {
      yield { type: "expert_failed", expert: EXPERT_IDS[r.index], round: 1 };
      continue;
    }
    round1.set(r.value.id, r.value.o);
    yield { type: "opinion", expert: r.value.id, opinion: { ...r.value.o, round: 1, changed: false } };
  }
  if (round1.size < 2) {
    yield { type: "error", code: "experts" };
    return;
  }

  const transcript = [...round1].map(([id, o]) => `${EXPERTS[id].name}: ${o.diseaseId} (${o.sureness}). ${o.message}`).join("\n");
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
    yield { type: "opinion", expert: id, opinion: { ...o, round: 2, changed: o.diseaseId !== round1.get(id)!.diseaseId } };
  }
  if (round2.size < 2) {
    yield { type: "error", code: "experts" };
    return;
  }

  try {
    const finals = [...round2].map(([id, o]) => `${EXPERTS[id].name}: ${o.diseaseId} (${o.sureness}). ${o.message}`).join("\n");
    const v = mock
      ? await mockVerdict(lang)
      : await askVision(env.judge(), "judge", {
          name: "verdict",
          schema: VerdictSchema,
          image,
          system: `${baseSystem(lang)}\n\nYou are the judge. You do not vote. You read the experts' final answers and make one decision the farmer can act on.`,
          prompt: [describeFirst(first), "The experts' answers after talking it over:", finals, "Decide the final answer, explain the deciding signs, and give three safe steps for today."].join("\n"),
        });
    const agree = [...round2.values()].filter((o) => o.diseaseId === v.diseaseId).length;
    yield {
      type: "verdict",
      verdict: { ...v, agree, voters: round2.size, replacesFirst: first.recognized && first.diseaseId !== v.diseaseId },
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
const MOCK_DELAY = { sprout: 1400, hat: 1900, leaf: 2400 } as const;

async function mockOpinion(id: ExpertId, round: 1 | 2, lang: Lang): Promise<ModelOpinion> {
  await new Promise((r) => setTimeout(r, MOCK_DELAY[id]));
  const m = MOCK[id];
  const t = STRINGS[lang];
  return round === 1
    ? { diseaseId: m.r1, message: t[m.m1], sureness: m.sure }
    : { diseaseId: m.r2, message: t[m.m2], sureness: "fairly_sure" };
}

async function mockVerdict(lang: Lang): Promise<z.infer<typeof VerdictSchema>> {
  await new Promise((r) => setTimeout(r, 1200));
  const t = STRINGS[lang];
  return {
    diseaseId: "tomato_early_blight",
    sureness: "fairly_sure",
    score: 7.4,
    decision: t.judgeText,
    steps: [t.s1, t.s2, t.s3],
  };
}
