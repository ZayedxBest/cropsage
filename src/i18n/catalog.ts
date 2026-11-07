// The known crops and diseases. The base model's prototype head and every expert answer must use
// one of these ids; the server rejects anything else. Shared by the app (display names) and the server
// (validation and the experts' guided-JSON enum).
//
// TODO(catalog): replace this starter set with the exact CDDM class list the base model is trained on.
// Only "Early blight" and "Late blight" (and their short labels) come from the design; every other
// name, and every Arabic name below them, was written for this starter set and needs review.

export type CropId = "tomato" | "potato" | "pepper" | "cucumber";

/** Crop names as they read after "On …" / "على …" (lower case in English, with the article in Arabic). */
export const CROP_NAMES: Record<CropId, { en: string; ar: string }> = {
  tomato: { en: "tomato", ar: "الطماطم" },
  potato: { en: "potato", ar: "البطاطس" },
  pepper: { en: "pepper", ar: "الفلفل" },
  cucumber: { en: "cucumber", ar: "الخيار" },
};

type Disease = {
  crop: CropId;
  healthy?: true;
  /** Full name ("Early blight") and the one-word bubble label ("Early"). */
  en: string;
  enShort: string;
  ar: string;
  arShort: string;
};

export const DISEASES = {
  tomato_early_blight: { crop: "tomato", en: "Early blight", enShort: "Early", ar: "اللفحة المبكرة", arShort: "مبكرة" },
  tomato_late_blight: { crop: "tomato", en: "Late blight", enShort: "Late", ar: "اللفحة المتأخرة", arShort: "متأخرة" },
  tomato_leaf_mold: { crop: "tomato", en: "Leaf mold", enShort: "Mold", ar: "عفن الأوراق", arShort: "عفن" },
  tomato_septoria_leaf_spot: { crop: "tomato", en: "Septoria leaf spot", enShort: "Septoria", ar: "تبقع الأوراق السبتوري", arShort: "سبتوريا" },
  tomato_bacterial_spot: { crop: "tomato", en: "Bacterial spot", enShort: "Bacterial", ar: "التبقع البكتيري", arShort: "بكتيري" },
  tomato_yellow_leaf_curl_virus: { crop: "tomato", en: "Yellow leaf curl virus", enShort: "Curl virus", ar: "فيروس تجعد الأوراق الأصفر", arShort: "تجعد" },
  tomato_healthy: { crop: "tomato", healthy: true, en: "Healthy", enShort: "Healthy", ar: "سليمة", arShort: "سليمة" },
  potato_early_blight: { crop: "potato", en: "Early blight", enShort: "Early", ar: "اللفحة المبكرة", arShort: "مبكرة" },
  potato_late_blight: { crop: "potato", en: "Late blight", enShort: "Late", ar: "اللفحة المتأخرة", arShort: "متأخرة" },
  potato_healthy: { crop: "potato", healthy: true, en: "Healthy", enShort: "Healthy", ar: "سليمة", arShort: "سليمة" },
  pepper_bacterial_spot: { crop: "pepper", en: "Bacterial spot", enShort: "Bacterial", ar: "التبقع البكتيري", arShort: "بكتيري" },
  pepper_healthy: { crop: "pepper", healthy: true, en: "Healthy", enShort: "Healthy", ar: "سليمة", arShort: "سليمة" },
  cucumber_downy_mildew: { crop: "cucumber", en: "Downy mildew", enShort: "Downy", ar: "البياض الزغبي", arShort: "زغبي" },
  cucumber_powdery_mildew: { crop: "cucumber", en: "Powdery mildew", enShort: "Powdery", ar: "البياض الدقيقي", arShort: "دقيقي" },
  cucumber_healthy: { crop: "cucumber", healthy: true, en: "Healthy", enShort: "Healthy", ar: "سليمة", arShort: "سليمة" },
} as const satisfies Record<string, Disease>;

export type DiseaseId = keyof typeof DISEASES;
export const DISEASE_IDS = Object.keys(DISEASES) as [DiseaseId, ...DiseaseId[]];

export const isDiseaseId = (v: string): v is DiseaseId => v in DISEASES;

export function diseaseName(id: DiseaseId, lang: "en" | "ar", short = false): string {
  const d: Disease = DISEASES[id];
  return lang === "ar" ? (short ? d.arShort : d.ar) : short ? d.enShort : d.en;
}

export function cropName(id: DiseaseId, lang: "en" | "ar"): string {
  return CROP_NAMES[DISEASES[id].crop][lang];
}

export const isHealthy = (id: DiseaseId) => "healthy" in DISEASES[id];

/**
 * Plants we don't check yet but can name, for "We think it's grape" under "We can't check this plant
 * yet". The judge picks one of these or "unsure", so the name is always one we wrote and reviewed.
 * Arabic names read after "نبتة" ("نعتقد أنها نبتة عنب").
 */
export const OTHER_PLANTS = {
  grape: { en: "grape", ar: "عنب" },
  citrus: { en: "citrus", ar: "حمضيات" },
  date_palm: { en: "date palm", ar: "نخيل" },
  mango: { en: "mango", ar: "مانجو" },
  fig: { en: "fig", ar: "تين" },
  banana: { en: "banana", ar: "موز" },
  olive: { en: "olive", ar: "زيتون" },
  rose: { en: "rose", ar: "ورد" },
  okra: { en: "okra", ar: "بامية" },
  eggplant: { en: "eggplant", ar: "باذنجان" },
  melon: { en: "melon", ar: "شمام" },
  watermelon: { en: "watermelon", ar: "بطيخ" },
  squash: { en: "squash", ar: "كوسا" },
  beans: { en: "beans", ar: "فاصوليا" },
  strawberry: { en: "strawberry", ar: "فراولة" },
  lettuce: { en: "lettuce", ar: "خس" },
  corn: { en: "corn", ar: "ذرة" },
  wheat: { en: "wheat", ar: "قمح" },
} as const satisfies Record<string, { en: string; ar: string }>;

export type OtherPlantId = keyof typeof OTHER_PLANTS;
export const OTHER_PLANT_IDS = Object.keys(OTHER_PLANTS) as [OtherPlantId, ...OtherPlantId[]];
