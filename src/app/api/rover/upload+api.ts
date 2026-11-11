import { handle } from "@/server/http";
import { requireRover, uploadCapture } from "@/server/rover";

/**
 * POST /api/rover/upload (rover): multipart form with roverId, captureId, ts, optional requestId,
 * and the files "weed" and "leaf" (JPEG, up to 8 MB each; a missing one comes with weedError or
 * leafError). The photos are cleaned and stored, then analysed in the background.
 */
export const POST = handle(async (request) => {
  await requireRover(request);
  const { id, duplicate } = await uploadCapture(request);
  return Response.json({ id, duplicate }, { status: duplicate ? 200 : 201 });
});
