import { z } from "zod/v4";

import { CROP_NAMES, DISEASES, type CropId, type DiseaseId } from "@/i18n/catalog";

/**
 * What the vision models are told to look for. Without this they only see disease ids and fall back
 * on the best-known disease (early blight) for almost any spotted leaf.
 *
 * Keyed by the catalog's types, so adding a crop or disease to the catalog (the CDDM list) will not
 * typecheck until it has a description here too.
 */
const CROP_LOOKS: Record<CropId, string> = {
  tomato: "compound leaf of several leaflets with deeply toothed, uneven edges; hairy and slightly wrinkled; strong smell.",
  potato: "compound leaf like tomato but leaflets are broader, oval and smoother, with only small teeth or none; small leaflets between the big ones.",
  pepper: "simple leaf, one piece: smooth, glossy, oval to lance-shaped with a pointed tip and a smooth edge.",
  cucumber: "large single leaf, rough and hairy, shaped like a hand with 3 to 5 shallow pointed lobes; long stalk.",
};

const DISEASE_SIGNS: Record<DiseaseId, string> = {
  tomato_early_blight: "brown spots up to about 1 cm with rings inside like a target, often a yellow area around them; starts on the oldest, lowest leaves.",
  tomato_late_blight: "large, irregular dark brown to black patches that look wet or greasy, often from the leaf edge or tip, with no target rings; pale green edge; white fuzzy growth underneath in damp weather; spreads fast.",
  tomato_leaf_mold: "pale green to yellow blotches on the upper side with no sharp edge; olive-green, brown or grey velvet mold on the underside below them.",
  tomato_septoria_leaf_spot: "many small round spots (2 to 5 mm) with a dark brown border and a grey or tan centre, often with tiny black dots inside; no rings; many spots on one leaf; starts low on the plant.",
  tomato_bacterial_spot: "many tiny dark brown to black spots (under 3 mm) that look greasy, sometimes with a yellow edge; spots can merge or fall out, leaving holes; no grey centre and no rings.",
  tomato_yellow_leaf_curl_virus: "small leaves curled upward and cupped, with yellow edges; plant stunted and bushy; no spots.",
  tomato_healthy: "even green colour, no spots, patches, mold or curling.",
  potato_early_blight: "dark brown spots with target rings, limited by the veins so they look angular, often with a yellow area around them; oldest leaves first.",
  potato_late_blight: "large dark, wet-looking patches, often at the leaf tip or edge, with a pale green border; white fuzzy growth underneath in damp weather; no target rings.",
  potato_healthy: "even green colour, no spots, patches or mold.",
  pepper_bacterial_spot: "small water-soaked spots that turn brown with a pale or yellow edge, often many per leaf; leaves turn yellow and drop.",
  pepper_healthy: "smooth, glossy, even green leaf with no spots or patches.",
  cucumber_downy_mildew: "angular yellow patches boxed in by the veins on the upper side, later turning brown; grey to purple fuzz underneath.",
  cucumber_powdery_mildew: "white or grey powder on the leaf surface, like flour, in round patches that spread to cover the leaf.",
  cucumber_healthy: "even green colour, no patches, powder or fuzz.",
};

/** Checklist the model ticks before it names a disease, so it looks first and decides second. */
export const SIGNS = [
  "target_rings",
  "small_round_spots_pale_centre",
  "tiny_dark_greasy_spots",
  "large_wet_dark_patches",
  "white_fuzzy_growth",
  "velvet_mold_underneath",
  "yellow_halo_around_spots",
  "angular_patches_between_veins",
  "white_powder",
  "yellowing",
  "holes",
  "upward_curling",
] as const;

/**
 * The checklist as a yes/no answer per sign. A fixed set of fields, not a list: a list has no fixed
 * end, and models repeated items in it until they ran out of tokens.
 */
export const SignsSchema = z.object(Object.fromEntries(SIGNS.map((s) => [s, z.boolean()])) as Record<(typeof SIGNS)[number], z.ZodBoolean>);
export type Signs = z.infer<typeof SignsSchema>;
export const seenSigns = (s: Signs) => SIGNS.filter((k) => s[k]);

/** Crops the model can recognize, plus a way out for any other plant and for photos with no leaf. */
export const LOOK_CROPS = [...(Object.keys(CROP_NAMES) as CropId[]), "other_plant", "not_a_leaf"] as const;
export type LookCrop = (typeof LOOK_CROPS)[number];

/** The guide as prompt text: how each crop's leaf looks, then each disease's signs. */
export function diagnosisGuide(): string {
  const crops = (Object.keys(CROP_LOOKS) as CropId[]).map((c) => `- ${c}: ${CROP_LOOKS[c]}`);
  const diseases = (Object.keys(DISEASE_SIGNS) as DiseaseId[]).map((d) => `- ${d} (on ${DISEASES[d].crop}): ${DISEASE_SIGNS[d]}`);
  return [
    "How to look:",
    "1. Name the crop from the leaf's shape and edges.",
    "2. Answer yes or no for each sign: yes only if you can actually see it in this photo.",
    "3. Pick the disease for that crop whose signs match best. Any spot, patch, powder or mold means it is not healthy.",
    "Several diseases make brown spots; tell them apart by size, rings, centre colour, how many spots, and what is on the underside.",
    "",
    "What each crop's leaf looks like:",
    ...crops,
    "Only these crops are on the list. Many other plants have spotted leaves too: citrus (thick, glossy, leathery leaf, often with a small wing on the stalk), grape (big leaf with 3 to 5 toothed lobes), rose (small toothed leaflets in a feather pattern), date palm (long narrow fronds), mango, fig, okra, eggplant, melon, squash, beans, wheat and others. For any of these, or any plant whose leaf does not match a crop above, answer other_plant and do not force a disease from the list.",
    "",
    "Signs of each disease:",
    ...diseases,
  ].join("\n");
}
