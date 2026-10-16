import Anthropic from "@anthropic-ai/sdk";

import { env } from "../env";
import { jsonSchemaFor, parseAs } from "./schema";
import { ExpertError, type VisionProvider } from "./types";

let client: Anthropic | null = null;
const getClient = () => (client ??= new Anthropic({ apiKey: env.anthropicKey() }));

/**
 * Claude vision call with structured JSON output. Server-side refusal fallback is on
 * (`fallbacks: "default"`), so a safety decline is retried on Anthropic's recommended model.
 */
export const askClaude: VisionProvider = async (model, req) => {
  const response = await getClient().beta.messages.create({
    model,
    max_tokens: 16000,
    betas: ["server-side-fallback-2026-07-01"],
    fallbacks: "default",
    system: req.system,
    output_config: { effort: "medium", format: { type: "json_schema", schema: jsonSchemaFor(req.schema) } },
    messages: [
      {
        role: "user",
        content: [
          { type: "image", source: { type: "base64", media_type: req.image.mimeType, data: req.image.data } },
          { type: "text", text: req.prompt },
        ],
      },
    ],
  });

  if (response.stop_reason === "refusal") throw new ExpertError("Claude declined to answer", "anthropic");
  if (response.stop_reason === "max_tokens") throw new ExpertError("Claude's answer was cut off", "anthropic");
  const text = response.content.flatMap((b) => (b.type === "text" ? [b.text] : [])).join("");
  try {
    return parseAs(req.schema, text);
  } catch {
    throw new ExpertError("Claude's answer didn't match the expected format", "anthropic");
  }
};
