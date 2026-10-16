import { z } from "zod/v4";

import { Sureness, type FirstAnswer } from "./diagnose";
import { env } from "./env";
import { ask, baseSystem, EXPERT_IDS, EXPERTS, type ExpertId, type Lang } from "./experts";
import type { Image } from "./providers/types";

/** One expert's message in a round (`.msg` in the debate sheet, bubble on the checking screen). */
export const OpinionSchema = z.object({
  answer: z.string().describe("Your diagnosis, in the farmer's language, e.g. 'Early blight'."),
  short: z.string().describe("Your diagnosis in one or two words for a small speech bubble, e.g. 'Early'."),
  message: z.string().describe("Two or three short sentences explaining what you see and why."),
  sureness: Sureness,
});
export type Opinion = z.infer<typeof OpinionSchema>;

export const SecondOpinionSchema = OpinionSchema.extend({
  changed: z.boolean().describe("True if your answer is different from your first-round answer."),
});
export type SecondOpinion = z.infer<typeof SecondOpinionSchema>;

/** The judge's decision (`.verdict-note`, `.sum`, Second opinion screen). */
export const VerdictSchema = z.object({
  answer: z.string().describe("Final diagnosis in the farmer's language."),
  short: z.string().describe("Final diagnosis in one or two words."),
  crop: z.string().describe("The crop, in the farmer's language, lower case."),
  sureness: Sureness,
  agree: z.number().int().min(0).max(3).describe("How many of the three experts gave this answer in round 2."),
  score: z.number().min(0).max(10).describe("Agreement score from 0 to 10, one decimal."),
  decision: z.string().describe("Two or three short sentences: the final answer and the signs that decided it."),
  steps: z.array(z.string()).length(3).describe("Exactly three short, safe things the farmer should do now."),
  replacesFirst: z.boolean().describe("True if the final answer differs from the first scan's answer."),
});
export type Verdict = z.infer<typeof VerdictSchema>;

export type DebateEvent =
  | { type: "round1"; expert: ExpertId; opinion: Opinion }
  | { type: "round2"; expert: ExpertId; opinion: SecondOpinion }
  | { type: "judge"; verdict: Verdict }
  | { type: "expert_failed"; expert: ExpertId; round: 1 | 2 }
  | { type: "error"; message: string };

const persona = (id: ExpertId, lang: Lang) => `${baseSystem(lang)}\n\nYou are ${EXPERTS[id].name}, ${EXPERTS[id].role}`;

const describeFirst = (first: FirstAnswer) =>
  first.healthy ? "The first quick scan said the leaf looks healthy." : `The first quick scan said: ${first.disease || "unknown"} on ${first.crop || "an unknown crop"} (${first.sureness}).`;

/**
 * Three experts look on their own, talk it over, then a judge decides.
 * Yields each result as soon as it's ready so the checking screen can follow along.
 */
export async function* debate(image: Image, lang: Lang, first: FirstAnswer): AsyncGenerator<DebateEvent> {
  // Round 1: each on its own. They don't see each other or the first scan.
  const round1 = new Map<ExpertId, Opinion>();
  for await (const r of settle(
    EXPERT_IDS.map((id) =>
      ask(id, {
        name: "opinion",
        schema: OpinionSchema,
        image,
        system: persona(id, lang),
        prompt: "Look at this leaf on your own and give your diagnosis. Other experts are looking separately.",
      }).then((opinion) => ({ id, opinion })),
    ),
  )) {
    if (r.ok) {
      round1.set(r.value.id, r.value.opinion);
      yield { type: "round1", expert: r.value.id, opinion: r.value.opinion };
    } else yield { type: "expert_failed", expert: EXPERT_IDS[r.index], round: 1 };
  }
  if (round1.size < 2) {
    yield { type: "error", message: "Not enough experts could look at the photo." };
    return;
  }

  // Round 2: each reads the first scan and everyone's reasons, then answers again.
  const transcript = [...round1]
    .map(([id, o]) => `${EXPERTS[id].name}: ${o.answer} (${o.sureness}). ${o.message}`)
    .join("\n");
  const round2 = new Map<ExpertId, SecondOpinion>();
  const talkers = EXPERT_IDS.filter((id) => round1.has(id));
  for await (const r of settle(
    talkers.map((id) =>
      ask(id, {
        name: "second_opinion",
        schema: SecondOpinionSchema,
        image,
        system: persona(id, lang),
        prompt: [
          describeFirst(first),
          "Here is what each expert said in round 1:",
          transcript,
          `Your round 1 answer was: ${round1.get(id)!.answer}.`,
          "Talk it over: look at the photo again, weigh the others' reasons, and give your final answer. Change your mind only if their reasons convince you; say why in your message.",
        ].join("\n"),
      }).then((opinion) => ({ id, opinion })),
    ),
  )) {
    if (r.ok) {
      round2.set(r.value.id, r.value.opinion);
      yield { type: "round2", expert: r.value.id, opinion: r.value.opinion };
    } else yield { type: "expert_failed", expert: talkers[r.index], round: 2 };
  }
  if (round2.size < 2) {
    yield { type: "error", message: "Not enough experts finished talking it over." };
    return;
  }

  // The judge reads round 2 and decides.
  const judge = env.judgeExpert();
  try {
    const verdict = await ask(judge, {
      name: "verdict",
      schema: VerdictSchema,
      image,
      system: `${baseSystem(lang)}\n\nYou are the judge. You read the experts' final answers and make one decision the farmer can act on.`,
      prompt: [
        describeFirst(first),
        "The experts' answers after talking it over:",
        [...round2].map(([id, o]) => `${EXPERTS[id].name}: ${o.answer} (${o.sureness}). ${o.message}`).join("\n"),
        `${3 - round2.size} expert(s) could not answer; count only the answers above when you fill 'agree'.`,
        "Decide the final answer, explain the deciding signs, and give three safe steps for today.",
      ].join("\n"),
    });
    yield { type: "judge", verdict };
  } catch {
    yield { type: "error", message: "The judge could not reach a decision." };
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
