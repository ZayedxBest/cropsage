import OpenAI from "openai";

import { env } from "../env";
import { jsonSchemaFor, parseAs } from "./schema";
import { ExpertError, type VisionProvider } from "./types";

let client: OpenAI | null = null;
const getClient = () => (client ??= new OpenAI({ apiKey: env.openaiKey() }));

/** GPT vision call through the Responses API with strict JSON Schema output. */
export const askGPT: VisionProvider = async (model, req) => {
  const response = await getClient().responses.create({
    model,
    instructions: req.system,
    input: [
      {
        role: "user",
        content: [
          { type: "input_image", image_url: `data:${req.image.mimeType};base64,${req.image.data}`, detail: "high" },
          { type: "input_text", text: req.prompt },
        ],
      },
    ],
    text: { format: { type: "json_schema", name: req.name, strict: true, schema: jsonSchemaFor(req.schema) } },
  });

  if (response.status !== "completed") throw new ExpertError(`GPT stopped early (${response.status})`, "openai");
  const refused = response.output.some(
    (item) => item.type === "message" && item.content.some((part) => part.type === "refusal"),
  );
  if (refused) throw new ExpertError("GPT declined to answer", "openai");
  try {
    return parseAs(req.schema, response.output_text);
  } catch {
    throw new ExpertError("GPT's answer didn't match the expected format", "openai");
  }
};
