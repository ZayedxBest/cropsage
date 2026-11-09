import { z } from "zod/v4";

import { meter, requireDevice } from "@/server/auth";
import { handle, ImageInput, readJson } from "@/server/http";
import { cleanImage } from "@/server/image";
import { keepOverlay, overlayLink } from "@/server/overlays";
import { findWeeds } from "@/server/weeds";

const Body = z.object({ image: ImageInput });

/** POST /api/weeds: the weeds in a field photo. The overlay stays on the server; the phone gets its id for Save and a link to show it. */
export const POST = handle(async (request, trace) => {
  const deviceId = await requireDevice(request);
  const body = await readJson(request, Body);
  const image = cleanImage(body.image);
  await meter(deviceId, "weeds");
  const { overlay, ...scan } = await findWeeds(image, trace);
  const overlayId = overlay ? await keepOverlay(deviceId, overlay) : null;
  const overlayUrl = overlayId ? await overlayLink(deviceId, overlayId) : null;
  return Response.json({ ...scan, overlayId, overlayUrl });
});
