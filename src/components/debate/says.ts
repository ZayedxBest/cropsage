import { diseaseName, type DiseaseId } from "@/i18n/catalog";
import type { ExpertId, Opinion } from "@/lib/types";
import type { Say } from "./Agent";

/**
 * What each expert says in a round, as bubble labels. Green ("early") marks the answer the team
 * settled on: the judge's answer when there is one, otherwise the round's most common answer.
 * Amber ("late") marks the odd one out, as in the design.
 */
export function roundSays(opinions: Opinion[], round: 1 | 2, lang: "en" | "ar", decided?: DiseaseId): Record<ExpertId, Say | null> {
  const mine = opinions.filter((o) => o.round === round);
  const lead = decided ?? mostCommon(mine.map((o) => o.diseaseId));
  const out: Record<ExpertId, Say | null> = { sprout: null, hat: null, leaf: null };
  for (const o of mine) out[o.expert] = { label: diseaseName(o.diseaseId, lang, true), tone: o.diseaseId === lead ? "early" : "late" };
  return out;
}

function mostCommon(ids: DiseaseId[]): DiseaseId | undefined {
  const counts = new Map<DiseaseId, number>();
  for (const id of ids) counts.set(id, (counts.get(id) ?? 0) + 1);
  let best: DiseaseId | undefined;
  let n = 1;
  for (const [id, c] of counts) if (c > n) [best, n] = [id, c];
  return best;
}
