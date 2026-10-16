import { z } from "zod/v4";

import { env } from "./env";
import { ask, baseSystem, EXPERTS, type Lang } from "./experts";
import type { Image } from "./providers/types";

export const Sureness = z.enum(["not_sure", "fairly_sure", "sure"]);

/** The quick first answer (`result()` in the design: "Looks like … On tomato. Not sure yet."). */
export const FirstAnswerSchema = z.object({
  isPlant: z.boolean().describe("False if the photo does not show a plant leaf clearly enough to judge."),
  crop: z.string().describe("The crop, in the farmer's language, lower case, e.g. 'tomato'. Empty if unknown."),
  healthy: z.boolean().describe("True if the leaf looks healthy."),
  disease: z.string().describe("Most likely problem in the farmer's language, e.g. 'Late blight'. Empty if healthy or not a plant."),
  sureness: Sureness.describe("How sure you are. Use not_sure unless the signs are clear."),
  spots: z
    .array(
      z.object({
        x: z.number().min(0).max(1).describe("Spot centre, fraction of image width from the left."),
        y: z.number().min(0).max(1).describe("Spot centre, fraction of image height from the top."),
        r: z.number().min(0).max(0.5).describe("Spot radius, fraction of image width."),
      }),
    )
    .max(12)
    .describe("Up to 12 visible spots or damaged areas that led to your answer."),
});
export type FirstAnswer = z.infer<typeof FirstAnswerSchema>;

export async function firstAnswer(image: Image, lang: Lang, crops: string[]): Promise<FirstAnswer> {
  const id = env.firstAnswerExpert();
  return ask(id, {
    name: "first_answer",
    schema: FirstAnswerSchema,
    image,
    system: `${baseSystem(lang)}\n\nYou are ${EXPERTS[id].name}, ${EXPERTS[id].role}`,
    prompt: [
      "Give a quick first answer about this leaf: which crop it is and the most likely disease or problem.",
      crops.length ? `The farmer grows: ${crops.join(", ")}.` : "",
      "This is only a first look; a fuller check by three experts may follow, so do not overstate how sure you are.",
    ]
      .filter(Boolean)
      .join("\n"),
  });
}
