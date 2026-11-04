import { z } from "zod/v4";

import { recoverDevice, requireDevice } from "@/server/auth";
import { clientIp, handle, readJson } from "@/server/http";

const Body = z.object({ code: z.string().min(1).max(40) });

/** POST /api/recover: sign this phone in to an existing device with its recovery code. */
export const POST = handle(async (request) => {
  // The phone's own token, so wrong codes can be counted per phone rather than per network.
  const caller = await requireDevice(request);
  const { code } = await readJson(request, Body);
  return Response.json(await recoverDevice(clientIp(request), caller, code));
});
