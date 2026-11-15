// Server-only configuration, read lazily so a missing setting fails only the request that needs it.
// Every value here is a server secret or server setting: never give any of them an EXPO_PUBLIC_ prefix,
// which would bake them into the app bundle.

export class ConfigError extends Error {}

function need(name: string, v: string | undefined): string {
  if (!v) throw new ConfigError(`Missing server setting ${name}`);
  return v;
}

const flag = (v: string | undefined) => v === "1" || v === "true";

/** One open-weight model behind an OpenAI-compatible API: our own vLLM server, or OpenRouter for testing. */
export type ModelEndpoint = {
  baseUrl: string;
  model: string;
  apiKey: string | undefined;
  hosted: boolean;
  /** Hosted only: let the model think briefly before answering. */
  reasoning: boolean;
};

/**
 * AI_PROVIDER=openrouter: hosted test mode, to see real answers before our GPU server exists.
 * The same open-weight models, served by OpenRouter. Production runs on our own vLLM servers.
 */
const hosted = () => process.env.AI_PROVIDER === "openrouter";

/**
 * OpenRouter ids for our models, and whether each thinks first (measured November 2026, fastest providers):
 * - Sprout and Straw Hat think: about the same speed, and Qwen is more accurate with it.
 * - Leafy doesn't: Nemotron was no more accurate thinking, and its thinking sometimes never ended.
 * - The judge doesn't: Gemma 4 26B thinking ran to the token limit every time without answering;
 *   without it, it answers in about 5 s with sensible scores.
 * Leafy's Nemotron 3 Nano Omni is only offered there as a free endpoint without JSON-schema output,
 * so testing uses Nemotron 3.5 Super VL, the closest open-weight vision model.
 */
const OPENROUTER_MODELS = {
  SPROUT: { model: "qwen/qwen3.8-27b", reasoning: true },
  STRAW_HAT: { model: "google/gemma-4-31b-it", reasoning: true },
  LEAFY: { model: "nvidia/nemotron-3.5-super-vl", reasoning: false },
  JUDGE: { model: "google/gemma-4-26b-a4b-it", reasoning: false },
} as const;

type Vars = { url?: string; model?: string; key?: string; hostedModel?: string };

/** Hosted mode uses OPENROUTER_<NAME>_MODEL (or the default above), never the vLLM served names. */
const endpoint = (prefix: keyof typeof OPENROUTER_MODELS, { url, model, key, hostedModel }: Vars): ModelEndpoint =>
  hosted()
    ? {
        baseUrl: (process.env.OPENROUTER_URL || "https://openrouter.ai/api/v1").replace(/\/+$/, ""),
        model: hostedModel || OPENROUTER_MODELS[prefix].model,
        apiKey: need("OPENROUTER_API_KEY", process.env.OPENROUTER_API_KEY),
        hosted: true,
        reasoning: OPENROUTER_MODELS[prefix].reasoning,
      }
    : {
        baseUrl: need(`${prefix}_URL`, url).replace(/\/+$/, ""),
        model: need(`${prefix}_MODEL`, model),
        apiKey: key || undefined,
        hosted: false,
        reasoning: false,
      };

/** Refuse to run if a secret was given an EXPO_PUBLIC_ name (that would ship it inside the app). */
export function assertNoPublicSecrets() {
  const leaked = Object.keys(process.env).filter((k) => k.startsWith("EXPO_PUBLIC_") && /KEY|SECRET|TOKEN|SERVICE|PASSWORD|PEPPER/i.test(k));
  if (leaked.length) throw new ConfigError(`Secrets must not use the EXPO_PUBLIC_ prefix: ${leaked.join(", ")}`);
}

export const env = {
  /** MOCK_AI=1: the base model, experts and judge return canned answers. No GPU server needed. Weeds: see mockWeeds. */
  mockAi: () => flag(process.env.MOCK_AI),
  /** MOCK_STORAGE=1: keep devices, checks and photos in server memory instead of Supabase. Development only. */
  mockStorage: () => flag(process.env.MOCK_STORAGE),
  /** AI_PROVIDER=openrouter: experts and judge on OpenRouter (testing only). */
  hosted,
  /** Our first-answer service isn't connected yet: in hosted test mode Sprout's model stands in (temporary). */
  firstAnswerFromExpert: () => !flag(process.env.MOCK_AI) && hosted() && !process.env.BASE_MODEL_URL,
  /**
   * Weeds are real as soon as WEEDS_URL points at our weed service, even with MOCK_AI=1.
   * Without it, or with MOCK_WEEDS=1, the design's three placeholder weeds stand in (never a VLM).
   */
  mockWeeds: () => !process.env.WEEDS_URL || flag(process.env.MOCK_WEEDS),
  /** What is mocked right now, sent to the app for the development MOCK badge. */
  mockedParts: () =>
    [
      flag(process.env.MOCK_AI) && "ai",
      (!process.env.WEEDS_URL || flag(process.env.MOCK_WEEDS)) && "weeds",
      flag(process.env.MOCK_STORAGE) && "storage",
    ].filter((p): p is string => !!p),

  /** The first-answer service (DINOv2 + DINOv3 + CLIP, prototype head on the catalog classes). */
  baseModelUrl: () => need("BASE_MODEL_URL", process.env.BASE_MODEL_URL).replace(/\/+$/, ""),
  baseModelKey: () => process.env.BASE_MODEL_KEY || undefined,
  /**
   * Our weed service (weed-vlm-service 2.x, answer format 2). It has no authentication or TLS of its own, so
   * only this backend calls it: on this machine over plain http, anywhere else over https through a
   * reverse proxy, which can check WEEDS_KEY (sent as a Bearer token; the service itself ignores it).
   */
  weedsUrl: () => {
    const url = need("WEEDS_URL", process.env.WEEDS_URL).replace(/\/+$/, "");
    let parsed: URL;
    try {
      parsed = new URL(url);
    } catch {
      throw new ConfigError("WEEDS_URL is not a URL");
    }
    const local = ["localhost", "127.0.0.1", "[::1]"].includes(parsed.hostname);
    if (parsed.protocol !== "https:" && !(parsed.protocol === "http:" && local)) {
      throw new ConfigError("WEEDS_URL must be https unless it is on this machine (the weed service has no TLS)");
    }
    return url;
  },
  weedsKey: () => process.env.WEEDS_KEY || undefined,
  /** One weed photo, not counting the wait in our queue. CPU takes 15-30 s; long photos queue behind each other. */
  weedsTimeoutMs: () => Number(process.env.WEEDS_TIMEOUT_MS) || 150_000,
  /** Photos waiting for the weed service before we answer "busy" instead of queueing more. */
  weedsQueueMax: () => Number(process.env.WEEDS_QUEUE_MAX) || 8,

  /** The three voting experts and the non-voting judge, each served by vLLM. */
  experts: {
    sprout: () =>
      endpoint("SPROUT", { url: process.env.SPROUT_URL, model: process.env.SPROUT_MODEL, key: process.env.SPROUT_KEY, hostedModel: process.env.OPENROUTER_SPROUT_MODEL }),
    hat: () =>
      endpoint("STRAW_HAT", { url: process.env.STRAW_HAT_URL, model: process.env.STRAW_HAT_MODEL, key: process.env.STRAW_HAT_KEY, hostedModel: process.env.OPENROUTER_STRAW_HAT_MODEL }),
    leaf: () =>
      endpoint("LEAFY", { url: process.env.LEAFY_URL, model: process.env.LEAFY_MODEL, key: process.env.LEAFY_KEY, hostedModel: process.env.OPENROUTER_LEAFY_MODEL }),
  },
  judge: () =>
    endpoint("JUDGE", { url: process.env.JUDGE_URL, model: process.env.JUDGE_MODEL, key: process.env.JUDGE_KEY, hostedModel: process.env.OPENROUTER_JUDGE_MODEL }),
  /** One model attempt. Hosted attempts are short: a slow provider is dropped and the call retried elsewhere. */
  modelTimeoutMs: () => Number(process.env.MODEL_TIMEOUT_MS) || (hosted() ? 30_000 : 90_000),

  supabaseUrl: () => need("SUPABASE_URL", process.env.SUPABASE_URL),
  supabaseServiceKey: () => need("SUPABASE_SERVICE_ROLE_KEY", process.env.SUPABASE_SERVICE_ROLE_KEY),
  /** Extra secret mixed into token and recovery-code hashes, so a database leak alone can't be brute-forced offline. */
  hashPepper: () => need("HASH_PEPPER", process.env.HASH_PEPPER),

  /**
   * The shared secret the CropSager rover sends as `Authorization: Bearer`. At least 32 characters;
   * the rover routes answer 503 without it. Never give it an EXPO_PUBLIC_ prefix.
   */
  roverToken: () => {
    const token = need("ROVER_TOKEN", process.env.ROVER_TOKEN);
    if (token.length < 32) throw new ConfigError("ROVER_TOKEN must be at least 32 characters");
    return token;
  },

  limits: {
    /** Photos the rover may have analysed per day (weed + leaf count as one capture). Separate from the phones' limits. */
    roverCapturesPerDay: () => Number(process.env.ROVER_CAPTURES_PER_DAY) || 300,
    /** "Take photos" requests per phone per hour. */
    roverRequestsPerHour: () => Number(process.env.ROVER_REQUESTS_PER_HOUR) || 60,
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
