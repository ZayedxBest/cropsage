import { z } from "zod/v4";

import { ConfigError } from "./env";
import { ExpertError, type Image } from "./providers/types";

/** About 7.5 MB of image once decoded. */
const MAX_IMAGE_BASE64 = 10_000_000;

export class HttpError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

export const ImageInput = z.object({
  data: z.string().min(100).max(MAX_IMAGE_BASE64),
  mimeType: z.enum(["image/jpeg", "image/png", "image/webp"]),
});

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

export const toImage = (i: z.infer<typeof ImageInput>): Image => ({ data: i.data.replace(/^data:[^,]+,/, ""), mimeType: i.mimeType });

/** Turn any thrown error into a JSON error response without leaking internals. */
export function errorResponse(e: unknown): Response {
  if (e instanceof HttpError) return Response.json({ error: e.message }, { status: e.status });
  if (e instanceof ExpertError) return Response.json({ error: e.message, provider: e.provider }, { status: 502 });
  if (e instanceof ConfigError) {
    console.error(e.message);
    return Response.json({ error: "Server is not configured" }, { status: 503 });
  }
  console.error(e);
  return Response.json({ error: "Something went wrong" }, { status: 500 });
}
