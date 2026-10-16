import { z } from "zod/v4";

import { env } from "./env";
import { ask, baseSystem, EXPERTS, type Lang } from "./experts";
import type { Image } from "./providers/types";

/** `weeds()` in the design: numbered boxes on the photo and a list of weed names. */
export const WeedScanSchema = z.object({
  isField: z.boolean().describe("False if the photo does not show crop rows or soil clearly enough to look for weeds."),
  weeds: z
    .array(
      z.object({
        name: z.string().describe("Common name of the weed in the farmer's language. Use a plain description if unsure."),
        x: z.number().min(0).max(1).describe("Left edge of the box, fraction of image width."),
        y: z.number().min(0).max(1).describe("Top edge of the box, fraction of image height."),
        w: z.number().min(0).max(1).describe("Box width, fraction of image width."),
        h: z.number().min(0).max(1).describe("Box height, fraction of image height."),
      }),
    )
    .max(12)
    .describe("Each weed plant to pull out, top of the photo first. Empty if there are none."),
});
export type WeedScan = z.infer<typeof WeedScanSchema>;

export async function findWeeds(image: Image, lang: Lang, crops: string[]): Promise<WeedScan> {
  const id = env.weedsExpert();
  const scan = await ask(id, {
    name: "weed_scan",
    schema: WeedScanSchema,
    image,
    system: `${baseSystem(lang)}\n\nYou are ${EXPERTS[id].name}. Today you are finding weeds growing among crop rows.`,
    prompt: [
      "Find every weed plant in this field photo that the farmer should pull out. Do not mark the crop plants.",
      crops.length ? `The farmer grows: ${crops.join(", ")}.` : "",
      "Give a tight box around each weed.",
    ]
      .filter(Boolean)
      .join("\n"),
  });
  // Keep boxes inside the photo and in top-to-bottom order (the scan beam finds them that way).
  const weeds = scan.weeds
    .map((w) => {
      const x = clamp(w.x);
      const y = clamp(w.y);
      return { ...w, x, y, w: clamp(w.w, 1 - x), h: clamp(w.h, 1 - y) };
    })
    .filter((w) => w.w > 0 && w.h > 0)
    .sort((a, b) => a.y + a.h / 2 - (b.y + b.h / 2));
  return { ...scan, weeds };
}

const clamp = (v: number, max = 1) => Math.min(max, Math.max(0, v));
