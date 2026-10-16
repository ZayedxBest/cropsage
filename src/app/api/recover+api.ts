import { z } from "zod/v4";

import { recoverDevice } from "@/server/auth";
import { errorResponse, readJson } from "@/server/http";

const Body = z.object({ code: z.string().min(12).max(40) });

/** POST /api/recover: sign this phone in to an existing device with its recovery code. */
export async function POST(request: Request) {
  try {
    const { code } = await readJson(request, Body);
    return Response.json(await recoverDevice(code));
  } catch (e) {
    return errorResponse(e);
  }
}
