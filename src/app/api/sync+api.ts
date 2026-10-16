import { requireDevice } from "@/server/auth";
import { handle } from "@/server/http";
import { loadAll } from "@/server/sync";

/** GET /api/sync: everything saved for this device (profile, and checks with short-lived photo links). */
export const GET = handle(async (request) => Response.json(await loadAll(await requireDevice(request)), { headers: { "Cache-Control": "no-store" } }));
