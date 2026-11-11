import { requireDevice } from "@/server/auth";
import { handle } from "@/server/http";
import { roverOverview } from "@/server/rover";

/** GET /api/rover/captures (app): rover online status, open requests and the latest captures, newest first. */
export const GET = handle(async (request) => {
  return Response.json(await roverOverview(await requireDevice(request)));
});
