import { z } from "zod/v4";

import { requireDevice } from "@/server/auth";
import { errorResponse, ImageInput, LangInput, readJson, toImage } from "@/server/http";
import { findWeeds } from "@/server/weeds";

const Body = z.object({ image: ImageInput, lang: LangInput, crops: z.array(z.string().max(40)).max(30).default([]) });

/** POST /api/weeds: find and box the weeds in a field photo. */
export async function POST(request: Request) {
  try {
    await requireDevice(request);
    const body = await readJson(request, Body);
    return Response.json(await findWeeds(toImage(body.image), body.lang, body.crops));
  } catch (e) {
    return errorResponse(e);
  }
}
