import { z } from "zod/v4";

import { recoverDevice } from "@/server/auth";
import { clientIp, handle, readJson } from "@/server/http";

const Body = z.object({ code: z.string().min(1).max(40) });

/** POST /api/recover: sign this phone in to an existing device with its recovery code. */
export const POST = handle(async (request) => {
  const { code } = await readJson(request, Body);
  return Response.json(await recoverDevice(clientIp(request), code));
});
