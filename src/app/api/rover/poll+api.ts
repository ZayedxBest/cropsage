import { HttpError, handle } from "@/server/http";
import { pollRequest, requireRover, RoverId } from "@/server/rover";

/** GET /api/rover/poll?roverId= (rover): waits up to ~25 s for a Take photos request from the app. */
export const GET = handle(async (request) => {
  await requireRover(request);
  const roverId = RoverId.safeParse(new URL(request.url).searchParams.get("roverId"));
  if (!roverId.success) throw new HttpError(400, "Missing or invalid roverId");
  return Response.json({ request: await pollRequest(roverId.data, request.signal) });
});
