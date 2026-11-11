import { handle, readJson } from "@/server/http";
import { heartbeat, HeartbeatInput, requireRover } from "@/server/rover";

/** POST /api/rover/heartbeat (rover): alive, with its camera status. Every 10 s. */
export const POST = handle(async (request) => {
  await requireRover(request);
  await heartbeat(await readJson(request, HeartbeatInput));
  return new Response(null, { status: 204 });
});
