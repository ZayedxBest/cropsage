import { z } from "zod/v4";

import { requireDevice } from "@/server/auth";
import { errorResponse, readJson } from "@/server/http";
import { ProfileInput, saveProfile } from "@/server/sync";

const Body = z.object({ profile: ProfileInput });

/** PUT /api/profile: replace this device's saved profile. */
export async function PUT(request: Request) {
  try {
    const deviceId = await requireDevice(request);
    const { profile } = await readJson(request, Body);
    await saveProfile(deviceId, profile);
    return new Response(null, { status: 204 });
  } catch (e) {
    return errorResponse(e);
  }
}
