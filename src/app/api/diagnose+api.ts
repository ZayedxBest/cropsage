import { z } from "zod/v4";

import { meter, requireDevice } from "@/server/auth";
import { firstAnswer } from "@/server/basemodel";
import { handle, ImageInput, LangInput, readJson } from "@/server/http";
import { cleanImage } from "@/server/image";

const Body = z.object({ image: ImageInput, lang: LangInput });

/** POST /api/diagnose: the base model's quick first answer for a leaf photo. */
export const POST = handle(async (request, trace) => {
  const deviceId = await requireDevice(request);
  const body = await readJson(request, Body);
  const image = cleanImage(body.image);
  await meter(deviceId, "diagnose");
  return Response.json(await firstAnswer(image, trace));
});
