import { cropName, diseaseName, type DiseaseId } from "./catalog";
import type { StringKey } from "./en";

type T = (k: StringKey) => string;
type Sureness = "not_sure" | "fairly_sure" | "sure";

/** Fill `{name}` slots in a template string. */
export const fill = (s: string, vars: Record<string, string | number>) => s.replace(/\{(\w+)\}/g, (_, k) => String(vars[k] ?? ""));

/** "On tomato. Not sure yet." built from the slots. */
export function metaLine(t: T, lang: "en" | "ar", id: DiseaseId, sureness: Sureness) {
  const sure = sureness === "sure" ? t("sureVery") : sureness === "fairly_sure" ? t("sureFairly") : t("sureNot");
  return `${fill(t("onCrop"), { crop: cropName(id, lang) })} ${sure}`;
}

/** The disease name, with Arabic/English picked from the catalog. */
export const disease = (lang: "en" | "ar", id: DiseaseId, short = false) => diseaseName(id, lang, short);

/** Weed counts: 1, 2, 3–10 and 11+ read differently in Arabic, so each has its own string. */
export function weedCount(t: T, n: number, kind: "pullOut" | "nWeeds") {
  if (n === 1) return t(`${kind}1`);
  if (n === 2) return t(`${kind}2`);
  if (n >= 3 && n <= 10) return fill(t(kind === "pullOut" ? "pullOutN" : "nWeeds"), { n });
  return fill(t(`${kind}Many`), { n });
}
