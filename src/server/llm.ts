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
    /** Worth one more try, on another provider when hosted: the answer ran away or was cut off. */
    readonly retryable = false,
    /** The OpenRouter provider that served the failed attempt, if known. */
    readonly provider?: string,
  ) {
    super(message);
  }
}

/**
 * Some guided-JSON backends let a model pad its answer with whitespace forever (JSON allows any amount
 * between tokens) until it hits max_tokens. Putting free text last in each schema (see debate.ts) stops
 * it in practice; this catches it early anyway. Real answers never contain this much whitespace in a row.
 */
const RUNAWAY_WHITESPACE = /\s{80}$/;

type Chunk = {
  model?: string;
  provider?: string;
  error?: { message?: string; code?: number };
  choices?: { delta?: { content?: string | null }; finish_reason?: string | null }[];
};

/**
 * The one model adapter: a vision chat completion against an OpenAI-compatible API (our vLLM servers,
 * or OpenRouter in hosted test mode), with guided JSON (`response_format: json_schema`) so the answer
 * always follows the schema. A runaway or cut-off answer is tried once more, on another provider when hosted.
 */
export async function askVision<T>(endpoint: ModelEndpoint, service: string, req: VisionRequest<T>, trace?: Trace): Promise<T> {
  const avoid: string[] = [];
  for (let attempt = 1; ; attempt++) {
    try {
      const { value, model, provider } = await request(endpoint, service, req, avoid);
      trace?.used(service, provider ? `${model}@${provider}` : model);
      return value;
    } catch (e) {
      const err = e instanceof ModelError ? e : new ModelError(`${service}: ${String(e)}`, service);
      trace?.used(service, `${endpoint.model}${err.provider ? `@${err.provider}` : ""} failed`);
      if (!err.retryable || attempt >= 2) throw err;
      console.warn(`${err.message}; trying again${err.provider ? ` without ${err.provider}` : ""}`);
      if (err.provider) avoid.push(err.provider);
    }
  }
}

/** OpenRouter's provider names ("DeepInfra") as the slugs its routing options take ("deepinfra"). */
const slug = (provider: string) => provider.toLowerCase().replace(/[^a-z0-9-]/g, "");

async function request<T>(endpoint: ModelEndpoint, service: string, req: VisionRequest<T>, avoid: string[]): Promise<{ value: T; model: string; provider?: string }> {
  const abort = new AbortController();
  const timeout = AbortSignal.timeout(env.modelTimeoutMs());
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
        // Thinking counts against max_tokens, so thinking models get more room (they use about 600).
        max_tokens: endpoint.hosted && endpoint.reasoning ? 3000 : 1500,
        stream: true,
        ...(endpoint.hosted
          ? {
              // Fastest providers first (the default picks the cheapest, often 5-10x slower), only ones that
              // honour the JSON schema, minus one that just failed.
              provider: { require_parameters: true, sort: "throughput", ...(avoid.length ? { ignore: avoid.map(slug) } : null) },
              // Short thinking kept out of the answer, or none (see OPENROUTER_MODELS in env.ts).
              reasoning: endpoint.reasoning ? { effort: "low", exclude: true } : { enabled: false },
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
      signal: AbortSignal.any([abort.signal, timeout]),
    });
  } catch {
    // A timeout is worth one more try elsewhere; an unreachable server is not.
    throw new ModelError(`${service}: ${timeout.aborted ? "model timed out" : "model server unreachable"}`, service, timeout.aborted);
  }
  if (!res.ok) {
    // The provider's own reason (no credits, no endpoint supports the schema…) goes to the server log only.
    const reason = (await res.text().catch(() => "")).slice(0, 300);
    throw new ModelError(`${service}: model server returned ${res.status} ${reason}`, service);
  }

  // Server-sent events: "data: {chunk}" lines, ": comment" keep-alives, and "data: [DONE]".
  let content = "";
  let model = endpoint.model;
  let provider: string | undefined;
  let finish: string | null | undefined;
  const reader = res.body!.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  try {
    read: for (;;) {
      const { done, value } = await reader.read();
      if (value) buffer += decoder.decode(value, { stream: true });
      let nl: number;
      while ((nl = buffer.indexOf("\n")) >= 0) {
        const line = buffer.slice(0, nl).trim();
        buffer = buffer.slice(nl + 1);
        if (!line.startsWith("data:")) continue;
        const data = line.slice(5).trim();
        if (data === "[DONE]") break read;
        const chunk = JSON.parse(data) as Chunk;
        if (chunk.model) model = chunk.model;
        if (chunk.provider) provider = chunk.provider;
        if (chunk.error) {
          throw new ModelError(`${service}: provider error ${chunk.error.code ?? ""} ${chunk.error.message ?? ""}`.trim(), service, true, provider);
        }
        const choice = chunk.choices?.[0];
        content += choice?.delta?.content ?? "";
        finish = choice?.finish_reason ?? finish;
        if (RUNAWAY_WHITESPACE.test(content)) {
          abort.abort();
          throw new ModelError(`${service}: model answer ran away into whitespace`, service, true, provider);
        }
      }
      if (done) break;
    }
  } catch (e) {
    if (e instanceof ModelError) throw e;
    throw new ModelError(`${service}: ${timeout.aborted ? "model timed out" : "model stream broke off"}`, service, true, provider);
  } finally {
    reader.cancel().catch(() => {});
  }

  if (finish === "length") throw new ModelError(`${service}: model answer was cut off`, service, true, provider);
  // Reasoning models may leave a think block in the content if vLLM's reasoning parser is off.
  const text = content.replace(/<think>[\s\S]*?<\/think>/g, "");
  try {
    return { value: parseAs(req.schema, text), model, provider };
  } catch (e) {
    // Which field failed and why (paths and rule names only, never the answer text).
    const why =
      e && typeof e === "object" && "issues" in e && Array.isArray(e.issues)
        ? (e.issues as { path: PropertyKey[]; message: string }[]).map((i) => `${i.path.join(".") || "(root)"}: ${i.message}`).join("; ")
        : "not valid JSON";
    throw new ModelError(`${service}: model answer didn't match the schema (${why.slice(0, 200)})`, service, true, provider);
  }
}
