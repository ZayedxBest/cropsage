import { z } from "zod/v4";

type Json = Record<string, unknown>;

/** Keywords some providers reject in strict mode. Bounds are re-checked by zod after parsing. */
const UNSUPPORTED = ["minimum", "maximum", "exclusiveMinimum", "exclusiveMaximum", "minLength", "maxLength", "minItems", "maxItems", "pattern", "format"];

/**
 * Zod schema -> JSON Schema that all three providers accept in strict mode:
 * every object closed (`additionalProperties: false`) with every property required,
 * and no numeric/length bounds.
 */
export function jsonSchemaFor(schema: z.ZodType): Json {
  const raw = z.toJSONSchema(schema, { target: "draft-7" }) as Json;
  delete raw.$schema;
  return close(raw);
}

function close(node: unknown): Json {
  if (!node || typeof node !== "object") return node as Json;
  if (Array.isArray(node)) return node.map(close) as unknown as Json;
  const out: Json = {};
  for (const [k, v] of Object.entries(node as Json)) {
    if (UNSUPPORTED.includes(k)) continue;
    out[k] = k === "properties" ? Object.fromEntries(Object.entries(v as Json).map(([pk, pv]) => [pk, close(pv)])) : close(v);
  }
  if (out.type === "object" && out.properties && typeof out.properties === "object") {
    out.additionalProperties = false;
    out.required = Object.keys(out.properties as Json);
  }
  return out;
}

/** Parse a model's JSON text and validate it. */
export function parseAs<T>(schema: z.ZodType<T>, text: string): T {
  const cleaned = text.trim().replace(/^```(?:json)?\s*|\s*```$/g, "");
  return schema.parse(JSON.parse(cleaned));
}
