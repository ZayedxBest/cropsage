import { z } from "zod/v4";

import { requireDevice } from "@/server/auth";
import { handle, ImageInput, readJson } from "@/server/http";
import { cleanImage, cleanOverlay } from "@/server/image";
import { CheckInput, clearChecks, saveCheck } from "@/server/sync";

const Body = z.object({
  check: CheckInput,
  photo: ImageInput.nullable().default(null),
  /** Weed checks: the weed service's overlay PNG (base64), as /api/weeds sent it. */
  overlay: z.string().min(100).max(5_600_000).nullable().default(null),
});

/** POST /api/checks: save one check with its cleaned photo (and weed overlay). Re-sending the same check id replaces it. */
export const POST = handle(async (request) => {
  const deviceId = await requireDevice(request);
  const { check, photo, overlay } = await readJson(request, Body);
  await saveCheck(deviceId, check, photo ? cleanImage(photo) : null, overlay ? cleanOverlay(overlay) : null);
  return new Response(null, { status: 204 });
});

/** DELETE /api/checks: "Clear my checks" removes every saved check, photo and overlay for this device. */
export const DELETE = handle(async (request) => {
  await clearChecks(await requireDevice(request));
  return new Response(null, { status: 204 });
});
