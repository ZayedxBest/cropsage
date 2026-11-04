import { z } from "zod/v4";

import { assertNoPublicSecrets, ConfigError, env } from "./env";
import { Trace } from "./trace";

export class HttpError extends Error {
  constructor(
    readonly status: number,
    message: string,
    readonly code?: string,
  ) {
    super(message);
  }
}

/** Base64 JPEG from the app. The real type and size are checked again when it is decoded. */
export const ImageInput = z.string().min(100).max(8_200_000);

export const LangInput = z.enum(["en", "ar"]);

export async function readJson<T>(request: Request, schema: z.ZodType<T>): Promise<T> {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    throw new HttpError(400, "Body must be JSON");
  }
  const parsed = schema.safeParse(body);
  if (!parsed.success) throw new HttpError(400, `Invalid request: ${z.prettifyError(parsed.error)}`);
  return parsed.data;
}

/** The caller's IP as seen by the host (Cloudflare on EAS Hosting), for per-IP limits. */
export function clientIp(request: Request): string {
  return (
    request.headers.get("cf-connecting-ip") ??
    request.headers.get("x-real-ip") ??
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ??
    "unknown"
  );
}

/** Turn any thrown error into a JSON error response without leaking internals. */
export function errorResponse(e: unknown): Response {
  if (e instanceof HttpError) {
    return Response.json({ error: e.message, ...(e.code ? { code: e.code } : null) }, { status: e.status });
  }
  if (e instanceof ConfigError) {
    console.error(e.message);
    return Response.json({ error: "Server is not configured" }, { status: 503 });
  }
  if (e instanceof Error && e.name === "ModelError") {
    console.error(e.message);
    return Response.json({ error: "The model could not answer", code: "model" }, { status: 502 });
  }
  console.error(e);
  return Response.json({ error: "Something went wrong" }, { status: 500 });
}

/**
 * Wrap a route handler: refuse to run with leaked public secrets, map errors to JSON responses,
 * log one line per request, and tell the app which parts are mocked (for the dev MOCK badge).
 */
export function handle(fn: (request: Request, trace: Trace) => Promise<Response>) {
  return async (request: Request) => {
    const trace = new Trace(`${request.method} ${new URL(request.url).pathname}`);
    let res: Response;
    try {
      assertNoPublicSecrets();
      res = await fn(request, trace);
    } catch (e) {
      res = errorResponse(e);
    }
    trace.finish(res.status);
    const mocked = env.mockedParts();
    if (mocked.length) res.headers.set("X-CropSage-Mock", mocked.join(","));
    return res;
  };
}
