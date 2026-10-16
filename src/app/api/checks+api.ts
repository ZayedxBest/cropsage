import { z } from "zod/v4";

import { requireDevice } from "@/server/auth";
import { handle, ImageInput, readJson } from "@/server/http";
import { cleanImage } from "@/server/image";
import { CheckInput, clearChecks, saveCheck } from "@/server/sync";

const Body = z.object({ check: CheckInput, photo: ImageInput.nullable().default(null) });

/** POST /api/checks: save one check and its cleaned photo. Re-sending the same check id replaces it. */
export const POST = handle(async (request) => {
  const deviceId = await requireDevice(request);
  const { check, photo } = await readJson(request, Body);
  await saveCheck(deviceId, check, photo ? cleanImage(photo) : null);
  return new Response(null, { status: 204 });
});

/** DELETE /api/checks: "Clear my checks" removes every saved check and photo for this device. */
export const DELETE = handle(async (request) => {
  await clearChecks(await requireDevice(request));
  return new Response(null, { status: 204 });
});
