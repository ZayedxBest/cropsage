import { HttpError } from "./http";
import { db, must } from "./supabase";

/** Crockford base32 without look-alikes (no 0/O, 1/I/L, U). */
const CODE_ALPHABET = "23456789ABCDEFGHJKMNPQRSTVWXYZ";

function randomBytes(n: number) {
  const b = new Uint8Array(n);
  crypto.getRandomValues(b);
  return b;
}

async function sha256(text: string) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

const toBase64Url = (b: Uint8Array) => btoa(String.fromCharCode(...b)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");

/** A recovery code like CROP-7K2M-9QX4-HT3V (12 random characters, about 59 bits). */
function newRecoveryCode() {
  const chars: string[] = [];
  // Rejection sampling keeps every character equally likely.
  const limit = 256 - (256 % CODE_ALPHABET.length);
  while (chars.length < 12) {
    for (const b of randomBytes(16)) if (b < limit && chars.length < 12) chars.push(CODE_ALPHABET[b % CODE_ALPHABET.length]);
  }
  return `CROP-${chars.slice(0, 4).join("")}-${chars.slice(4, 8).join("")}-${chars.slice(8).join("")}`;
}

/** Accept the code with any spacing, dashes or case. */
export function normalizeCode(code: string) {
  const s = code
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, "")
    .replace(/^CROP/, "");
  return s.length === 12 ? `CROP-${s.slice(0, 4)}-${s.slice(4, 8)}-${s.slice(8)}` : null;
}

async function issueToken(deviceId: string) {
  const token = toBase64Url(randomBytes(32));
  must(await db().from("device_tokens").insert({ token_hash: await sha256(token), device_id: deviceId }));
  return token;
}

/** First launch: create an anonymous device. The recovery code is shown to the farmer and never stored in plain text. */
export async function registerDevice() {
  const recoveryCode = newRecoveryCode();
  const device = must(
    await db().from("devices").insert({ recovery_code_hash: await sha256(recoveryCode) }).select("id").single(),
  ) as { id: string };
  return { deviceId: device.id, token: await issueToken(device.id), recoveryCode };
}

/** New phone or reinstall: trade the recovery code for a fresh token on the same device. */
export async function recoverDevice(code: string) {
  const normalized = normalizeCode(code);
  if (!normalized) throw new HttpError(400, "That code doesn't look right");
  const found = must(
    await db().from("devices").select("id").eq("recovery_code_hash", await sha256(normalized)).maybeSingle(),
  ) as { id: string } | null;
  if (!found) throw new HttpError(404, "No farm found for that code");
  return { deviceId: found.id, token: await issueToken(found.id) };
}

/** Resolve `Authorization: Bearer <token>` to a device id, or reject the request. */
export async function requireDevice(request: Request): Promise<string> {
  const header = request.headers.get("authorization") ?? "";
  const token = header.startsWith("Bearer ") ? header.slice(7).trim() : "";
  if (!token) throw new HttpError(401, "Missing device token");
  const row = must(
    await db().from("device_tokens").select("device_id").eq("token_hash", await sha256(token)).maybeSingle(),
  ) as { device_id: string } | null;
  if (!row) throw new HttpError(401, "Unknown device token");
  // Best-effort activity stamp; never fail the request over it.
  db()
    .from("devices")
    .update({ last_seen_at: new Date().toISOString() })
    .eq("id", row.device_id)
    .then(() => {});
  return row.device_id;
}
