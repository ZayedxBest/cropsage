import { z } from "zod/v4";

import { handle, readJson } from "@/server/http";
import { newPairCode, requireRover, RoverId } from "@/server/rover";

const Body = z.object({ roverId: RoverId });

/** POST /api/rover/pair (rover): a one-time code for linking a phone. Never logged. */
export const POST = handle(async (request) => {
  await requireRover(request);
  const { roverId } = await readJson(request, Body);
  return Response.json(await newPairCode(roverId));
});
