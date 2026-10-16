import type { z } from "zod/v4";

export type Image = { data: string; mimeType: "image/jpeg" | "image/png" | "image/webp" };

export type VisionRequest<T> = {
  /** Who the model is and how it must answer. */
  system: string;
  /** The task for this call. */
  prompt: string;
  image: Image;
  /** Output schema: sent to the model as JSON Schema and used to validate its answer. */
  schema: z.ZodType<T>;
  /** Short name for the schema (OpenAI requires one). */
  name: string;
};

export type VisionProvider = <T>(model: string, req: VisionRequest<T>) => Promise<T>;

/** The model declined or its answer didn't match the schema. */
export class ExpertError extends Error {
  constructor(
    message: string,
    readonly provider: string,
  ) {
    super(message);
  }
}
