import { GoogleGenAI } from "@google/genai";

import { env } from "../env";
import { jsonSchemaFor, parseAs } from "./schema";
import { ExpertError, type VisionProvider } from "./types";

let client: GoogleGenAI | null = null;
const getClient = () => (client ??= new GoogleGenAI({ apiKey: env.geminiKey() }));

/** Gemini vision call with structured JSON output. */
export const askGemini: VisionProvider = async (model, req) => {
  const response = await getClient().models.generateContent({
    model,
    contents: [
      {
        role: "user",
        parts: [{ inlineData: { mimeType: req.image.mimeType, data: req.image.data } }, { text: req.prompt }],
      },
    ],
    config: {
      systemInstruction: req.system,
      responseMimeType: "application/json",
      responseJsonSchema: jsonSchemaFor(req.schema),
    },
  });

  const text = response.text;
  if (!text) throw new ExpertError("Gemini returned no answer", "gemini");
  try {
    return parseAs(req.schema, text);
  } catch {
    throw new ExpertError("Gemini's answer didn't match the expected format", "gemini");
  }
};
