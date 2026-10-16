import { registerDevice } from "@/server/auth";
import { clientIp, handle } from "@/server/http";

/** POST /api/device: first launch. Creates an anonymous device and returns its token and recovery code. */
export const POST = handle(async (request) => Response.json(await registerDevice(clientIp(request)), { status: 201 }));
