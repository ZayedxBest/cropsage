import { requireDevice } from "@/server/auth";
import { errorResponse } from "@/server/http";
import { loadAll } from "@/server/sync";

/** GET /api/sync: everything saved for this device (profile and checks with photo links). */
export async function GET(request: Request) {
  try {
    const deviceId = await requireDevice(request);
    return Response.json(await loadAll(deviceId), { headers: { "Cache-Control": "no-store" } });
  } catch (e) {
    return errorResponse(e);
  }
}
