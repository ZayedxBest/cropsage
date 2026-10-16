import { z } from "zod/v4";

import { requireDevice } from "@/server/auth";
import { handle, readJson } from "@/server/http";
import { ProfileInput, saveProfile } from "@/server/sync";

const Body = z.object({ profile: ProfileInput });

/** PUT /api/profile: replace this device's saved profile. */
export const PUT = handle(async (request) => {
  const deviceId = await requireDevice(request);
  await saveProfile(deviceId, (await readJson(request, Body)).profile);
  return new Response(null, { status: 204 });
});
