import { z } from "zod/v4";

import { requireDevice } from "@/server/auth";
import { handle, HttpError } from "@/server/http";
import { captureRequestStatus, requestCapture } from "@/server/rover";

/** POST /api/rover/request (app): ask the rover to take photos now. */
export const POST = handle(async (request) => {
  const deviceId = await requireDevice(request);
  return Response.json(await requestCapture(deviceId), { status: 201 });
});

/** GET /api/rover/request?id= (app): how that request is going. */
export const GET = handle(async (request) => {
  const deviceId = await requireDevice(request);
  const id = z.uuid().safeParse(new URL(request.url).searchParams.get("id"));
  if (!id.success) throw new HttpError(400, "Missing or invalid id");
  return Response.json(await captureRequestStatus(deviceId, id.data));
});
