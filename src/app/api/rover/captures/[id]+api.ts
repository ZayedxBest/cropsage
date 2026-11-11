import { z } from "zod/v4";

import { requireDevice } from "@/server/auth";
import { handle, HttpError } from "@/server/http";
import { captureDetail } from "@/server/rover";

/** GET /api/rover/captures/:id (app): one capture with its results and short-lived photo links. */
export const GET = handle(async (request) => {
  const deviceId = await requireDevice(request);
  const id = z.uuid().safeParse(new URL(request.url).pathname.split("/").pop());
  if (!id.success) throw new HttpError(400, "Invalid capture id");
  return Response.json(await captureDetail(deviceId, id.data));
});
