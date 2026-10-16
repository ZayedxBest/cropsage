import { registerDevice } from "@/server/auth";
import { errorResponse } from "@/server/http";

/** POST /api/device: first launch. Creates an anonymous device and returns its token and recovery code. */
export async function POST() {
  try {
    return Response.json(await registerDevice(), { status: 201 });
  } catch (e) {
    return errorResponse(e);
  }
}
