// Server-only configuration. Read lazily so a missing key fails the request that needs it,
// not the whole server.

export class ConfigError extends Error {}

function need(name: string, v: string | undefined): string {
  if (!v) throw new ConfigError(`Missing server secret ${name}`);
  return v;
}

export const env = {
  anthropicKey: () => need("ANTHROPIC_API_KEY", process.env.ANTHROPIC_API_KEY),
  geminiKey: () => need("GEMINI_API_KEY", process.env.GEMINI_API_KEY),
  openaiKey: () => need("OPENAI_API_KEY", process.env.OPENAI_API_KEY),
  supabaseUrl: () => need("SUPABASE_URL", process.env.SUPABASE_URL),
  supabaseServiceKey: () => need("SUPABASE_SERVICE_ROLE_KEY", process.env.SUPABASE_SERVICE_ROLE_KEY),

  /** Model behind each expert. Override to swap a model without code changes. */
  models: {
    sprout: () => process.env.SPROUT_MODEL || "claude-opus-5-5",
    hat: () => process.env.STRAW_HAT_MODEL || "gemini-3.8-flash",
    leaf: () => process.env.LEAFY_MODEL || "gpt-6-astra",
  },
  /** Which expert gives the quick first answer, judges the debate, and finds weeds. */
  firstAnswerExpert: () => (process.env.FIRST_ANSWER_EXPERT || "sprout") as "sprout" | "hat" | "leaf",
  judgeExpert: () => (process.env.JUDGE_EXPERT || "sprout") as "sprout" | "hat" | "leaf",
  weedsExpert: () => (process.env.WEEDS_EXPERT || "hat") as "sprout" | "hat" | "leaf",
};
