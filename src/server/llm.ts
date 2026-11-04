import type { z } from "zod/v4";

import { env, type ModelEndpoint } from "./env";
import { jsonSchemaFor, parseAs } from "./schema";
import type { CleanImage } from "./image";
import type { Trace } from "./trace";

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

type ChatCompletion = { model?: string; choices?: { message?: { content?: string | null }; finish_reason?: string }[] };

/**
 * The one model adapter: a vision chat completion against an OpenAI-compatible API (our vLLM servers,
 * or OpenRouter in hosted test mode), with guided JSON (`response_format: json_schema`) so the answer
 * always follows the schema.
 */
export async function askVision<T>(endpoint: ModelEndpoint, service: string, req: VisionRequest<T>, trace?: Trace): Promise<T> {
  try {
    const { value, model } = await request(endpoint, service, req);
    trace?.used(service, model);
    return value;
  } catch (e) {
    trace?.used(service, `${endpoint.model} failed`);
    throw e;
  }
}

async function request<T>(endpoint: ModelEndpoint, service: string, req: VisionRequest<T>): Promise<{ value: T; model: string }> {
  let res: Response;
  try {
    res = await fetch(`${endpoint.baseUrl}/chat/completions`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(endpoint.apiKey ? { Authorization: `Bearer ${endpoint.apiKey}` } : null),
        ...(endpoint.hosted ? { "X-Title": "CropSage (test)" } : null),
      },
      body: JSON.stringify({
        model: endpoint.model,
        temperature: 0.2,
        // Hosted reasoning models count their thinking against max_tokens, so they get more room.
        max_tokens: endpoint.hosted ? 6000 : 1500,
        ...(endpoint.hosted
          ? {
              // Only route to OpenRouter providers that honour the JSON schema; keep thinking short and out of the answer.
              provider: { require_parameters: true },
              reasoning: { effort: "low", exclude: true },
            }
          : null),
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
    throw new ModelError(`${service}: ${e instanceof Error && e.name === "TimeoutError" ? "model timed out" : "model server unreachable"}`, service);
  }
  if (!res.ok) {
    // The provider's own reason (no credits, no endpoint supports the schema…) goes to the server log only.
    const reason = (await res.text().catch(() => "")).slice(0, 300);
    throw new ModelError(`${service}: model server returned ${res.status} ${reason}`, service);
  }

  const body = (await res.json()) as ChatCompletion;
  const choice = body.choices?.[0];
  if (choice?.finish_reason === "length") throw new ModelError(`${service}: model answer was cut off`, service);
  // Reasoning models may leave a think block in the content if vLLM's reasoning parser is off.
  const text = (choice?.message?.content ?? "").replace(/<think>[\s\S]*?<\/think>/g, "");
  try {
    return { value: parseAs(req.schema, text), model: body.model || endpoint.model };
  } catch {
    throw new ModelError(`${service}: model answer didn't match the schema`, service);
  }
}
