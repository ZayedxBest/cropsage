import { z } from "zod/v4";

import { meter, requireDevice } from "@/server/auth";
import { handle, ImageInput, readJson } from "@/server/http";
import { cleanImage } from "@/server/image";
import { findWeeds } from "@/server/weeds";

const Body = z.object({ image: ImageInput });

/** POST /api/weeds: our weed detector's boxes for a field photo. */
export const POST = handle(async (request, trace) => {
  const deviceId = await requireDevice(request);
  const body = await readJson(request, Body);
  const image = cleanImage(body.image);
  await meter(deviceId, "weeds");
  return Response.json(await findWeeds(image, trace));
});
