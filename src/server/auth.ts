import { env } from "./env";
import { HttpError } from "./http";
import { getStore } from "./store";

/** Crockford-style alphabet without look-alikes (no 0/O, 1/I/L, U). */
const CODE_ALPHABET = "23456789ABCDEFGHJKMNPQRSTVWXYZ";

function randomBytes(n: number) {
  const b = new Uint8Array(n);
  crypto.getRandomValues(b);
  return b;
}

const hex = (buf: ArrayBuffer) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");

/** In mock storage mode a fixed pepper is fine; with real storage HASH_PEPPER is required. */
const pepper = () => (env.mockStorage() ? process.env.HASH_PEPPER || "mock-pepper" : env.hashPepper());

/**
 * Secrets are stored as two values: a short lookup (to find the row by index) and a full HMAC
 * (compared in constant time). The database never sees a comparison it could leak timing on.
 */
export async function digest(secret: string) {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(pepper()), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const [lookup, hash] = await Promise.all([
    crypto.subtle.sign("HMAC", key, new TextEncoder().encode(`lookup:${secret}`)),
    crypto.subtle.sign("HMAC", key, new TextEncoder().encode(`verify:${secret}`)),
  ]);
  return { lookup: hex(lookup).slice(0, 24), hash: hex(hash) };
}

/** Constant-time comparison of two hex digests. */
export function safeEqual(a: string, b: string) {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

const toBase64Url = (b: Uint8Array) => btoa(String.fromCharCode(...b)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");

/** `n` random characters from CODE_ALPHABET. Rejection sampling keeps every character equally likely. */
export function randomCode(n: number) {
  const chars: string[] = [];
  const limit = 256 - (256 % CODE_ALPHABET.length);
  while (chars.length < n) {
    for (const b of randomBytes(16)) if (b < limit && chars.length < n) chars.push(CODE_ALPHABET[b % CODE_ALPHABET.length]);
  }
  return chars.join("");
}

/** A recovery code like CROP-7K2M-9QX4-HT3V (12 random characters, about 59 bits). */
function newRecoveryCode() {
  const s = randomCode(12);
  return `CROP-${s.slice(0, 4)}-${s.slice(4, 8)}-${s.slice(8)}`;
}

/** Accept the code with any spacing, dashes or case. */
export function normalizeCode(code: string) {
  const s = code.toUpperCase().replace(/[^A-Z0-9]/g, "").replace(/^CROP/, "");
  return s.length === 12 ? `CROP-${s.slice(0, 4)}-${s.slice(4, 8)}-${s.slice(8)}` : null;
}

async function issueToken(deviceId: string) {
  const token = toBase64Url(randomBytes(32));
  const { lookup, hash } = await digest(token);
  await getStore().addToken(deviceId, lookup, hash);
  return token;
}

const HOUR = 3600;

async function limitByIp(ip: string, action: "register", max: number) {
  if ((await getStore().bump(`${action}:${ip}`, HOUR)) > max) {
    throw new HttpError(429, "Too many attempts. Try again later.", "rate_limited");
  }
}

/** First launch: create an anonymous device. The recovery code is returned once and stored only as a hash. */
export async function registerDevice(ip: string) {
  await limitByIp(ip, "register", env.limits.registerPerIpPerHour());
  const recoveryCode = newRecoveryCode();
  const { lookup, hash } = await digest(recoveryCode);
  const deviceId = await getStore().createDevice(lookup, hash);
  return { deviceId, token: await issueToken(deviceId), recoveryCode };
}

/**
 * New phone or reinstall: trade the recovery code for a fresh token on the same device.
 *
 * Wrong codes lock out the phone making the attempts and the code being tried, not the network:
 * farmers on one mobile network often share an IP. A much looser per-IP count of wrong codes stays
 * as a backstop against someone registering many phones to keep guessing.
 */
export async function recoverDevice(ip: string, callerDeviceId: string, code: string) {
  const store = getStore();
  const lockWindow = env.limits.recoverLockoutMinutes() * 60;
  const normalized = normalizeCode(code);
  const { lookup, hash } = await digest(normalized ?? `invalid:${code}`);

  const counters: [key: string, max: number][] = [
    [`recover_fail:device:${callerDeviceId}`, env.limits.recoverFailuresPerDevice()],
    [`recover_fail:code:${lookup}`, env.limits.recoverFailuresPerCode()],
    [`recover_fail:ip:${ip}`, env.limits.recoverFailuresPerIp()],
  ];
  for (const [key, max] of counters) {
    if ((await store.peek(key, lockWindow)) >= max) {
      throw new HttpError(429, "Too many wrong codes. Try again later.", "locked_out");
    }
  }

  const found = normalized ? await store.findDeviceByRecovery(lookup) : null;
  if (!found || !safeEqual(found.recoveryHash, hash)) {
    await Promise.all(counters.map(([key]) => store.bump(key, lockWindow)));
    throw new HttpError(404, "That code didn't work", "bad_code");
  }
  return { deviceId: found.id, token: await issueToken(found.id) };
}

/** Resolve `Authorization: Bearer <token>` to a device id, or reject the request. */
export async function requireDevice(request: Request): Promise<string> {
  const header = request.headers.get("authorization") ?? "";
  const token = header.startsWith("Bearer ") ? header.slice(7).trim() : "";
  if (!token || token.length > 100) throw new HttpError(401, "Missing device token", "auth");
  const { lookup, hash } = await digest(token);
  const row = await getStore().findToken(lookup);
  if (!row || !safeEqual(row.hash, hash)) throw new HttpError(401, "Unknown device token", "auth");
  // Best-effort activity stamp; never fail the request over it.
  getStore().touchDevice(row.deviceId).catch(() => {});
  return row.deviceId;
}

type Metered = "diagnose" | "debate" | "weeds";

/** Per-device daily limit on the routes that run models, so open registration can't run up the GPU bill. */
export async function meter(deviceId: string, route: Metered) {
  const max = { diagnose: env.limits.diagnosePerDay, debate: env.limits.debatePerDay, weeds: env.limits.weedsPerDay }[route]();
  const day = new Date().toISOString().slice(0, 10);
  if ((await getStore().bump(`use:${route}:${deviceId}:${day}`, 86400)) > max) {
    throw new HttpError(429, "Daily limit reached. Try again tomorrow.", "daily_limit");
  }
}
