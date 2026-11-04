// Server-only configuration, read lazily so a missing setting fails only the request that needs it.
// Every value here is a server secret or server setting: never give any of them an EXPO_PUBLIC_ prefix,
// which would bake them into the app bundle.

export class ConfigError extends Error {}

function need(name: string, v: string | undefined): string {
  if (!v) throw new ConfigError(`Missing server setting ${name}`);
  return v;
}

const flag = (v: string | undefined) => v === "1" || v === "true";

/** One self-hosted model behind vLLM's OpenAI-compatible API. */
export type ModelEndpoint = { baseUrl: string; model: string; apiKey: string | undefined };

const endpoint = (prefix: string, url: string | undefined, model: string | undefined, key: string | undefined): ModelEndpoint => ({
  baseUrl: need(`${prefix}_URL`, url).replace(/\/+$/, ""),
  model: need(`${prefix}_MODEL`, model),
  apiKey: key || undefined,
});

/** Refuse to run if a secret was given an EXPO_PUBLIC_ name (that would ship it inside the app). */
export function assertNoPublicSecrets() {
  const leaked = Object.keys(process.env).filter((k) => k.startsWith("EXPO_PUBLIC_") && /KEY|SECRET|TOKEN|SERVICE|PASSWORD|PEPPER/i.test(k));
  if (leaked.length) throw new ConfigError(`Secrets must not use the EXPO_PUBLIC_ prefix: ${leaked.join(", ")}`);
}

export const env = {
  /** MOCK_AI=1: the base model, experts, judge and weed detector return canned answers. No GPU server needed. */
  mockAi: () => flag(process.env.MOCK_AI),
  /** MOCK_STORAGE=1: keep devices, checks and photos in server memory instead of Supabase. Development only. */
  mockStorage: () => flag(process.env.MOCK_STORAGE),

  /** The first-answer service (DINOv2 + DINOv3 + CLIP, prototype head on the catalog classes). */
  baseModelUrl: () => need("BASE_MODEL_URL", process.env.BASE_MODEL_URL).replace(/\/+$/, ""),
  baseModelKey: () => process.env.BASE_MODEL_KEY || undefined,
  /** The weed detection service. */
  weedsModelUrl: () => need("WEEDS_MODEL_URL", process.env.WEEDS_MODEL_URL).replace(/\/+$/, ""),
  weedsModelKey: () => process.env.WEEDS_MODEL_KEY || undefined,

  /** The three voting experts and the non-voting judge, each served by vLLM. */
  experts: {
    sprout: () => endpoint("SPROUT", process.env.SPROUT_URL, process.env.SPROUT_MODEL, process.env.SPROUT_KEY),
    hat: () => endpoint("STRAW_HAT", process.env.STRAW_HAT_URL, process.env.STRAW_HAT_MODEL, process.env.STRAW_HAT_KEY),
    leaf: () => endpoint("LEAFY", process.env.LEAFY_URL, process.env.LEAFY_MODEL, process.env.LEAFY_KEY),
  },
  judge: () => endpoint("JUDGE", process.env.JUDGE_URL, process.env.JUDGE_MODEL, process.env.JUDGE_KEY),
  modelTimeoutMs: () => Number(process.env.MODEL_TIMEOUT_MS) || 90_000,

  supabaseUrl: () => need("SUPABASE_URL", process.env.SUPABASE_URL),
  supabaseServiceKey: () => need("SUPABASE_SERVICE_ROLE_KEY", process.env.SUPABASE_SERVICE_ROLE_KEY),
  /** Extra secret mixed into token and recovery-code hashes, so a database leak alone can't be brute-forced offline. */
  hashPepper: () => need("HASH_PEPPER", process.env.HASH_PEPPER),

  limits: {
    diagnosePerDay: () => Number(process.env.LIMIT_DIAGNOSE_PER_DAY) || 40,
    debatePerDay: () => Number(process.env.LIMIT_DEBATE_PER_DAY) || 10,
    weedsPerDay: () => Number(process.env.LIMIT_WEEDS_PER_DAY) || 40,
    registerPerIpPerHour: () => Number(process.env.LIMIT_REGISTER_PER_IP_HOUR) || 10,
    /** Wrong recovery codes before a lockout: per phone, per code tried, and a looser per-IP backstop. */
    recoverFailuresPerDevice: () => Number(process.env.RECOVER_FAILURES_PER_DEVICE) || 5,
    recoverFailuresPerCode: () => Number(process.env.RECOVER_FAILURES_PER_CODE) || 5,
    recoverFailuresPerIp: () => Number(process.env.RECOVER_FAILURES_PER_IP) || 50,
    recoverLockoutMinutes: () => Number(process.env.RECOVER_LOCKOUT_MINUTES) || 60,
  },
};
