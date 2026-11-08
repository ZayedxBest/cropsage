// Arabic for the weed service's impact sentences (one per species and stage).
//
// The service sends its impact sentences in English only. Each row keeps the English sentence it
// was translated from: if the service's sentence changes, the old Arabic no longer matches and the
// app shows the new English sentence marked "not translated yet" instead of a stale translation.
//
// TODO(weeds-ar): NOT TRANSLATED YET. Every `ar: null` below still shows in English, marked
// (all 60 rows as of weed service 1.1.0). Add Arabic only after an agronomist has checked it.
// Copied from the service's app/data/impact_table.csv (1.1.0).

import type { WeedId, WeedStage } from "./catalog";

type Row = { en: string; ar: string | null };

export const WEED_IMPACT: Record<WeedId, Record<WeedStage, Row>> = {
  MorningGlory: {
    Vegetative: { en: "Morning glory vines interfere with crops; seedling removal is preferable before they twine around crop stems and become difficult to control.", ar: null },
    Flowering_Seeding: { en: "Where morning glory seed is forming, preventing maturation matters because seeds can remain viable in soil for long periods.", ar: null },
    Uncertain: { en: "Morning glories are climbing weeds that can become agricultural problems under favorable conditions.", ar: null },
  },
  Goosegrass: {
    Vegetative: { en: "Goosegrass competes with crops; removing vegetative plants before flowering limits competition and prevents seed-producing escapes.", ar: null },
    Flowering_Seeding: { en: "Flowering goosegrass escapes should be removed before seed maturation to avoid adding new seed to the soil.", ar: null },
    Uncertain: { en: "Goosegrass emerges over an extended season, allowing later plants to compete with crops and replenish the seedbank.", ar: null },
  },
  "Creeping thistle": {
    Vegetative: { en: "Repeated removal of vegetative creeping-thistle shoots depletes storage roots, limiting regrowth and competition with crops.", ar: null },
    Flowering_Seeding: { en: "Preventing creeping-thistle seed maturation limits spread to new sites, although established patches also require control of spreading roots.", ar: null },
    Uncertain: { en: "Creeping thistle is a perennial weed that spreads through storage roots as well as seeds.", ar: null },
  },
  "Small geranium": {
    Vegetative: { en: "Small geranium can trouble root and vegetable crops; its slow early growth provides an opportunity for control before establishment.", ar: null },
    Flowering_Seeding: { en: "Even small geranium plants can replenish the soil seedbank, making prevention of further seed set important.", ar: null },
    Uncertain: { en: "Small geranium infests lawns and pastures and can persist through winter.", ar: null },
  },
  "German chamomile": {
    Vegetative: { en: "Vegetative German chamomile competes with cereals, so controlling it before reproduction limits competition and subsequent seed return.", ar: null },
    Flowering_Seeding: { en: "Preventing German chamomile seed maturation limits replenishment of a seedbank whose seeds can remain viable for years.", ar: null },
    Uncertain: { en: "German chamomile can compete with wheat, with lower weed densities associated with higher wheat yields.", ar: null },
  },
  Ragweed: {
    Vegetative: { en: "Ragweed seedlings grow rapidly and compete with crops; early control is preferable before stem elongation and stronger root establishment.", ar: null },
    Flowering_Seeding: { en: "Ragweed seed can persist in soil; preventing new seed set avoids replenishing a seedbank that can sustain future infestations.", ar: null },
    Uncertain: { en: "Ragweed can re-root in moist soil, allowing incompletely removed plants to sustain infestations.", ar: null },
  },
  "Thorn apple": {
    Vegetative: { en: "Thorn apple grows upward rapidly, so early removal of seedlings limits crop competition before plants overtop the crop.", ar: null },
    Flowering_Seeding: { en: "Thorn apple retains seeds on standing plants; preventing their maturation and return to soil reduces future infestation.", ar: null },
    Uncertain: { en: "Thorn apple responds strongly to nutrient supply, so excessive fertilization can favor this crop weed.", ar: null },
  },
  Waterhemp: {
    Vegetative: { en: "Waterhemp competes with crops, but tiny seedlings are vulnerable to mechanical weeding, making early control valuable.", ar: null },
    Flowering_Seeding: { en: "Flowering waterhemp should be removed from the field to prevent cut plants from producing seed and replenishing the seedbank.", ar: null },
    Uncertain: { en: "Waterhemp can recover rapidly after clipping, so cutting alone may leave plants able to continue the infestation.", ar: null },
  },
  SpottedSpurge: {
    Vegetative: { en: "Spotted spurge can reduce crop growth; early cultivation targets seedlings before established mats become difficult to control.", ar: null },
    Flowering_Seeding: { en: "Prevent further spotted-spurge seed set promptly, because prolific seed production sustains new infestations.", ar: null },
    Uncertain: { en: "Spotted spurge can host fungal diseases of cultivated crops in addition to suppressing desirable plant growth.", ar: null },
  },
  Carpetweed: {
    Vegetative: { en: "Carpetweed competes poorly under taller vegetation; early pulling or hoeing prevents spreading mats from occupying open cultivated ground.", ar: null },
    Flowering_Seeding: { en: "Carpetweed spreads through reseeding, so removal before seed maturation prevents further spread of unwanted seed.", ar: null },
    Uncertain: { en: "Carpetweed forms spreading mats on disturbed cultivated ground but competes poorly under taller vegetation.", ar: null },
  },
  "White goosefoot": {
    Vegetative: { en: "White goosefoot competes with crops; cultivation can bury tiny seedlings while preserving the crop’s initial competitive advantage.", ar: null },
    Flowering_Seeding: { en: "Flowered white goosefoot can continue producing seeds after mowing, so remove flowering plants to limit further seedbank replenishment.", ar: null },
    Uncertain: { en: "White goosefoot produces abundant, long-lived seed, making prevention of repeated seed return important for long-term management.", ar: null },
  },
  "Hybrid goosefoot": {
    Vegetative: { en: "Hybrid goosefoot occurs among weeds competing early with maize for nutrients, making early removal important.", ar: null },
    Flowering_Seeding: { en: "Preventing hybrid goosefoot seed set limits replenishment of a persistent soil seedbank.", ar: null },
    Uncertain: { en: "Hybrid goosefoot produces dormant seeds that can persist in soil and support later infestations.", ar: null },
  },
  "Cockspur grass": {
    Vegetative: { en: "Cockspur grass grows rapidly in summer crops, so timely cultivation of seedlings limits competition before plants become established.", ar: null },
    Flowering_Seeding: { en: "Removing reproductive cockspur-grass escapes before seed maturation limits new seed input and supports long-term control.", ar: null },
    Uncertain: { en: "Cockspur grass can root where tillers contact soil, allowing surviving plants to remain troublesome after incomplete control.", ar: null },
  },
  "Red-root amaranth": {
    Vegetative: { en: "Red-root amaranth competes with crops; cultivate at emergence, when tiny seedlings can be buried before larger plants become established.", ar: null },
    Flowering_Seeding: { en: "Flowered red-root amaranth can form seeds after mowing or light tillage, so remove reproductive plants to prevent additional seed return.", ar: null },
    Uncertain: { en: "Red-root amaranth responds strongly to nitrogen and phosphorus, so excessive fertility can favor its growth.", ar: null },
  },
  "Benghal Dayflower": {
    Vegetative: { en: "Benghal dayflower threatens cotton production; starting control at planting limits establishment before creeping stems root and spread.", ar: null },
    Flowering_Seeding: { en: "Benghal dayflower produces seeds both above and below ground, so preventing further seed production is urgent.", ar: null },
    Uncertain: { en: "Benghal dayflower can re-establish from stem fragments left after cultivation.", ar: null },
  },
  Burclover: {
    Vegetative: { en: "Unwanted burclover can hinder clover establishment; removing vegetative plants prevents them from supplying hard seed for later reinfestation.", ar: null },
    Flowering_Seeding: { en: "Preventing burclover seed maturation limits dispersal in hooked burrs and the supply of seed that can remain viable for years.", ar: null },
    Uncertain: { en: "Burclover can host the cherry X-disease pathogen and its leafhopper vector, increasing disease-management concerns in cherry orchards.", ar: null },
  },
  Rice_Sedge: {
    Vegetative: { en: "Rice sedge can infest major crops; removing vegetative plants before flowering prevents seed production and renewed infestation.", ar: null },
    Flowering_Seeding: { en: "Rice sedge can produce another generation within the same season, making prevention of further seed set urgent.", ar: null },
    Uncertain: { en: "Rice sedge is a major weed of rice, cotton and soybean in warm, wet environments.", ar: null },
  },
  Common_Mallow: {
    Vegetative: { en: "Weedy mallows can reduce crop yields; removing young plants is easier before their taproots become woody and difficult to extract.", ar: null },
    Flowering_Seeding: { en: "Preventing mallow seed set reduces future infestations because hard-coated seeds can remain viable in soil.", ar: null },
    Uncertain: { en: "Large mallow plants can interfere with crop harvesting machinery, while dense infestations can lower yields.", ar: null },
  },
  Congress_Grass: {
    Vegetative: { en: "Congress grass competes with young crops; early intervention is important before rapid flowering and seed production allow spread.", ar: null },
    Flowering_Seeding: { en: "Congress grass can produce seed repeatedly, and buried seed can persist; preventing further seed set limits continuing spread.", ar: null },
    Uncertain: { en: "Congress grass can reduce crop yields and contaminate harvested grain.", ar: null },
  },
  Horse_Purslane: {
    Vegetative: { en: "Horse purslane competes with crops; early growth offers an effective control window before reproduction adds persistent seed.", ar: null },
    Flowering_Seeding: { en: "Horse-purslane seeds can remain viable in soil for years, so preventing further seed maturation limits future infestations.", ar: null },
    Uncertain: { en: "Horse purslane is a troublesome summer weed that competes with a range of agricultural crops.", ar: null },
  },
};

/** The sentence in the farmer's language, or the English one marked as not translated yet. */
export function impactText(species: WeedId, stage: WeedStage, en: string, lang: "en" | "ar"): { text: string; translated: boolean } {
  if (lang === "en") return { text: en, translated: true };
  const row = WEED_IMPACT[species]?.[stage];
  return row?.ar && row.en === en ? { text: row.ar, translated: true } : { text: en, translated: false };
}
