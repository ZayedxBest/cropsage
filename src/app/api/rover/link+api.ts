import { z } from "zod/v4";

import { requireDevice } from "@/server/auth";
import { handle, readJson } from "@/server/http";
import { linkWithCode } from "@/server/rover";

const Body = z.object({ code: z.string().min(4).max(20) });

/** POST /api/rover/link (app): link this phone to the rover that printed the code. */
export const POST = handle(async (request) => {
  const deviceId = await requireDevice(request);
  const { code } = await readJson(request, Body);
  return Response.json(await linkWithCode(deviceId, code));
});
