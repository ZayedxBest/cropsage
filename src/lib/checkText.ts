import { cropName, diseaseName } from "@/i18n/catalog";
import type { StringKey } from "@/i18n/en";
import { fill, weedCount } from "@/i18n/format";
import type { Check } from "@/state/checks";

type T = (k: StringKey) => string;

/** Title of a saved check: "Early blight on tomato" or "3 weeds in your field". */
export function checkTitle(check: Check, t: T, lang: "en" | "ar"): string {
  const r = check.result;
  if (!r) return t(check.t ?? (check.kind === "field" ? "rWeeds" : "rEarly"));
  if (r.kind === "field") return weedCount(t, r.weeds.length, "nWeeds");
  if (r.verdict.offList) return t("offList");
  const id = r.verdict.diseaseId;
  return fill(t("diseaseOnCrop"), { disease: diseaseName(id, lang), crop: cropName(id, lang) });
}
