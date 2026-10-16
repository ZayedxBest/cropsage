import type { z } from "zod/v4";

import { env, type ModelEndpoint } from "./env";
import { jsonSchemaFor, parseAs } from "./schema";
import type { CleanImage } from "./image";

export type VisionRequest<T> = {
  system: string;
  prompt: string;
  image: CleanImage;
  /** Sent to vLLM for guided decoding, and used again to validate the answer. */
  schema: z.ZodType<T>;
  name: string;
};

/** The model's answer couldn't be used (timeout, server error, or it didn't match the schema). */
export class ModelError extends Error {
  override name = "ModelError";
  constructor(
    message: string,
    readonly service: string,
  ) {
    super(message);
  }
}

type ChatCompletion = { choices?: { message?: { content?: string | null }; finish_reason?: string }[] };

/**
 * The one model adapter: a vision chat completion against vLLM's OpenAI-compatible API, with
 * guided JSON (`response_format: json_schema`) so the answer always follows the schema.
 */
export async function askVision<T>(endpoint: ModelEndpoint, service: string, req: VisionRequest<T>): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`${endpoint.baseUrl}/chat/completions`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(endpoint.apiKey ? { Authorization: `Bearer ${endpoint.apiKey}` } : null),
      },
      body: JSON.stringify({
        model: endpoint.model,
        temperature: 0.2,
        max_tokens: 1500,
        messages: [
          { role: "system", content: req.system },
          {
            role: "user",
            content: [
              { type: "image_url", image_url: { url: `data:image/jpeg;base64,${req.image.base64}` } },
              { type: "text", text: req.prompt },
            ],
          },
        ],
        response_format: { type: "json_schema", json_schema: { name: req.name, strict: true, schema: jsonSchemaFor(req.schema) } },
      }),
      signal: AbortSignal.timeout(env.modelTimeoutMs()),
    });
  } catch (e) {
    throw new ModelError(e instanceof Error && e.name === "TimeoutError" ? "Model timed out" : "Model server unreachable", service);
  }
  if (!res.ok) throw new ModelError(`Model server returned ${res.status}`, service);

  const body = (await res.json()) as ChatCompletion;
  const choice = body.choices?.[0];
  if (choice?.finish_reason === "length") throw new ModelError("Model answer was cut off", service);
  // Reasoning models may leave a think block in the content if vLLM's reasoning parser is off.
  const text = (choice?.message?.content ?? "").replace(/<think>[\s\S]*?<\/think>/g, "");
  try {
    return parseAs(req.schema, text);
  } catch {
    throw new ModelError("Model answer didn't match the schema", service);
  }
}
