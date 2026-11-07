import { CROP_NAMES, cropName, diseaseName, OTHER_PLANTS, type DiseaseId, type OtherPlantId } from "./catalog";
import type { StringKey } from "./en";
import { STRINGS } from "./index";

type T = (k: StringKey) => string;
type Sureness = "not_sure" | "fairly_sure" | "sure";

/** Fill `{name}` slots in a template string. */
export const fill = (s: string, vars: Record<string, string | number>) => s.replace(/\{(\w+)\}/g, (_, k) => String(vars[k] ?? ""));

/** "On tomato. Not sure yet." built from the slots. */
export function metaLine(t: T, lang: "en" | "ar", id: DiseaseId, sureness: Sureness) {
  const sure = sureness === "sure" ? t("sureVery") : sureness === "fairly_sure" ? t("sureFairly") : t("sureNot");
  return `${fill(t("onCrop"), { crop: cropName(id, lang) })} ${sure}`;
}

/** Every crop we know, as one phrase: "tomato, potato, pepper and cucumber". */
export function cropList(lang: "en" | "ar") {
  const names = Object.values(CROP_NAMES).map((n) => n[lang]);
  if (lang === "ar") return names.join(" و");
  return names.length < 2 ? names.join("") : `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;
}

/** The line under "We can't check this plant yet": the experts' guess at the plant, if any, then what we do check. */
export function offListLine(lang: "en" | "ar", plant?: OtherPlantId) {
  const t = STRINGS[lang];
  const sub = fill(t.offListSub, { crops: cropList(lang) });
  // Older checks or a name we don't know: just leave the guess out.
  const name = plant && plant in OTHER_PLANTS ? OTHER_PLANTS[plant][lang] : undefined;
  return name ? `${fill(t.offListPlant, { plant: name })} ${sub}` : sub;
}

type Answer = { diseaseId: DiseaseId; offList?: boolean };
/** One key per answer, so every "not on our list" counts as the same answer. */
export const answerKey = (a: Answer) => (a.offList ? "off_list" : a.diseaseId);
/** An expert's or the judge's answer as a name: the disease, or "Not on our list". */
export const answerName = (lang: "en" | "ar", a: Answer, short = false) =>
  a.offList ? STRINGS[lang][short ? "offListShort" : "offList"] : diseaseName(a.diseaseId, lang, short);

/** The disease name, with Arabic/English picked from the catalog. */
export const disease = (lang: "en" | "ar", id: DiseaseId, short = false) => diseaseName(id, lang, short);

/** Weed counts: 1, 2, 3–10 and 11+ read differently in Arabic, so each has its own string. */
export function weedCount(t: T, n: number, kind: "pullOut" | "nWeeds") {
  if (n === 1) return t(`${kind}1`);
  if (n === 2) return t(`${kind}2`);
  if (n >= 3 && n <= 10) return fill(t(kind === "pullOut" ? "pullOutN" : "nWeeds"), { n });
  return fill(t(`${kind}Many`), { n });
}
