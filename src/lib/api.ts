import Constants from "expo-constants";
import { fetch as streamingFetch } from "expo/fetch";
import * as Secure from "expo-secure-store";
import { Platform } from "react-native";

import { useSession } from "@/state/session";

import type { CheckResult, DebateEvent, FirstAnswer, Weed } from "./types";

/**
 * The app's only way to reach the server. In development the API routes run on the Expo dev server;
 * in production set EXPO_PUBLIC_API_URL (a public URL, not a secret).
 */
function baseUrl(): string {
  const configured = process.env.EXPO_PUBLIC_API_URL;
  if (configured) return configured.replace(/\/+$/, "");
  const host = Constants.expoConfig?.hostUri;
  return host ? `http://${host}` : "";
}

/** What went wrong, in the terms the screens show (errOffline / errServer / restoreBad). */
export type ApiErrorKind = "offline" | "server" | "limit" | "bad_code" | "locked";
export class ApiError extends Error {
  constructor(readonly kind: ApiErrorKind) {
    super(kind);
  }
}

/** Phone keychain/keystore. The web build (used for development) has none, so it falls back to localStorage. */
const SecureStore =
  Platform.OS === "web"
    ? {
        getItemAsync: async (k: string) => globalThis.localStorage?.getItem(k) ?? null,
        setItemAsync: async (k: string, v: string) => globalThis.localStorage?.setItem(k, v),
        deleteItemAsync: async (k: string) => globalThis.localStorage?.removeItem(k),
      }
    : Secure;

const TOKEN = "cropsage.deviceToken";
const CODE = "cropsage.recoveryCode";

let registering: Promise<string> | null = null;

/** The device token, registering this phone on first use. */
async function token(): Promise<string> {
  const saved = await SecureStore.getItemAsync(TOKEN);
  if (saved) return saved;
  registering ??= (async () => {
    const res = await raw("/api/device", { method: "POST" });
    const body = (await res.json()) as { token: string; recoveryCode: string };
    await SecureStore.setItemAsync(TOKEN, body.token);
    await SecureStore.setItemAsync(CODE, body.recoveryCode);
    return body.token;
  })().finally(() => {
    registering = null;
  });
  return registering;
}

export const getRecoveryCode = () => SecureStore.getItemAsync(CODE);

async function raw(path: string, init: RequestInit & { auth?: string }, useStreaming = false): Promise<Response> {
  const { auth, ...rest } = init;
  const headers = { ...(rest.body ? { "Content-Type": "application/json" } : null), ...(auth ? { Authorization: `Bearer ${auth}` } : null) };
  let res: Response;
  try {
    res = useStreaming
      ? ((await streamingFetch(`${baseUrl()}${path}`, { ...rest, headers } as never)) as unknown as Response)
      : await fetch(`${baseUrl()}${path}`, { ...rest, headers });
  } catch {
    throw new ApiError("offline");
  }
  if (__DEV__) {
    const mock = res.headers.get("x-cropsage-mock");
    if (mock !== useSession.getState().mock) useSession.setState({ mock });
  }
  if (res.ok) return res;
  const body = (await res.json().catch(() => ({}))) as { code?: string };
  if (res.status === 429) throw new ApiError(body.code === "locked_out" ? "locked" : body.code === "daily_limit" ? "limit" : "server");
  if (body.code === "bad_code") throw new ApiError("bad_code");
  if (res.status === 401) throw new AuthError();
  throw new ApiError("server");
}

class AuthError extends Error {}

/** Authenticated request. If the server no longer knows this phone, register again once and retry. */
async function call(path: string, init: RequestInit = {}, useStreaming = false): Promise<Response> {
  try {
    return await raw(path, { ...init, auth: await token() }, useStreaming);
  } catch (e) {
    if (!(e instanceof AuthError)) throw e;
    await SecureStore.deleteItemAsync(TOKEN);
    try {
      return await raw(path, { ...init, auth: await token() }, useStreaming);
    } catch (e2) {
      throw e2 instanceof AuthError ? new ApiError("server") : e2;
    }
  }
}

export async function diagnose(image: string, lang: "en" | "ar"): Promise<FirstAnswer> {
  return (await call("/api/diagnose", { method: "POST", body: JSON.stringify({ image, lang }) })).json();
}

export async function findWeeds(image: string): Promise<{ weeds: Weed[] }> {
  return (await call("/api/weeds", { method: "POST", body: JSON.stringify({ image }) })).json();
}

/** The expert debate: calls `onEvent` for each line of the stream as it arrives. */
export async function debate(image: string, lang: "en" | "ar", first: FirstAnswer, onEvent: (e: DebateEvent) => void) {
  const res = await call("/api/debate", { method: "POST", body: JSON.stringify({ image, lang, first }) }, true);
  const reader = res.body?.getReader();
  if (!reader) throw new ApiError("server");
  const decoder = new TextDecoder();
  let buffer = "";
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (value) buffer += decoder.decode(value, { stream: true });
      let nl: number;
      while ((nl = buffer.indexOf("\n")) >= 0) {
        const line = buffer.slice(0, nl).trim();
        buffer = buffer.slice(nl + 1);
        if (line) onEvent(JSON.parse(line) as DebateEvent);
      }
      if (done) break;
    }
  } catch (e) {
    throw e instanceof ApiError ? e : new ApiError("offline");
  }
}

// ---- sync ----

export type RemoteCheck = { id: string; ts: number; result: CheckResult; photoUrl: string | null };
export type RemoteData = { profile: (Record<string, unknown> & { updatedAt: string }) | null; checks: RemoteCheck[] };

export async function pullAll(): Promise<RemoteData> {
  return (await call("/api/sync")).json();
}

export async function pushProfile(profile: Record<string, unknown>) {
  await call("/api/profile", { method: "PUT", body: JSON.stringify({ profile }) });
}

export async function pushCheck(check: { id: string; ts: number; result: CheckResult }, photo: string | null) {
  await call("/api/checks", { method: "POST", body: JSON.stringify({ check, photo }) });
}

export async function clearRemoteChecks() {
  await call("/api/checks", { method: "DELETE" });
}

/**
 * Sign this phone in to the farm that owns `code`. Replaces this phone's token and stored code.
 * Sent with this phone's own token, so the server counts wrong codes per phone.
 */
export async function recover(code: string) {
  const res = await call("/api/recover", { method: "POST", body: JSON.stringify({ code }) });
  const body = (await res.json()) as { token: string };
  await SecureStore.setItemAsync(TOKEN, body.token);
  const plain = code.toUpperCase().replace(/[^A-Z0-9]/g, "").replace(/^CROP/, "");
  await SecureStore.setItemAsync(CODE, `CROP-${plain.slice(0, 4)}-${plain.slice(4, 8)}-${plain.slice(8, 12)}`);
}
