import { z } from "zod/v4";

import { requireDevice } from "@/server/auth";
import { firstAnswer } from "@/server/diagnose";
import { errorResponse, ImageInput, LangInput, readJson, toImage } from "@/server/http";

const Body = z.object({ image: ImageInput, lang: LangInput, crops: z.array(z.string().max(40)).max(30).default([]) });

/** POST /api/diagnose: the quick first answer for a leaf photo. */
export async function POST(request: Request) {
  try {
    await requireDevice(request);
    const body = await readJson(request, Body);
    return Response.json(await firstAnswer(toImage(body.image), body.lang, body.crops));
  } catch (e) {
    return errorResponse(e);
  }
}
