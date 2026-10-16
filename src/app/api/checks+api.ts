import { z } from "zod/v4";

import { requireDevice } from "@/server/auth";
import { errorResponse, ImageInput, readJson, toImage } from "@/server/http";
import { CheckInput, clearChecks, saveCheck } from "@/server/sync";

const Body = z.object({ check: CheckInput, photo: ImageInput.nullable().default(null) });

/** POST /api/checks: save one check (and its photo). Re-sending the same check id replaces it. */
export async function POST(request: Request) {
  try {
    const deviceId = await requireDevice(request);
    const { check, photo } = await readJson(request, Body);
    await saveCheck(deviceId, check, photo ? toImage(photo) : null);
    return new Response(null, { status: 204 });
  } catch (e) {
    return errorResponse(e);
  }
}

/** DELETE /api/checks: "Clear my checks" — remove every saved check and photo for this device. */
export async function DELETE(request: Request) {
  try {
    await clearChecks(await requireDevice(request));
    return new Response(null, { status: 204 });
  } catch (e) {
    return errorResponse(e);
  }
}
