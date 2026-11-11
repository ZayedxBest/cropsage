import { decode, encode } from "jpeg-js";

import { HttpError } from "./http";

/** A photo that has been checked and re-encoded: real JPEG, no EXIF/GPS or other metadata, bounded size. */
export type CleanImage = { bytes: Uint8Array; base64: string; width: number; height: number };

/** About 6 MB once decoded. */
export const MAX_IMAGE_BYTES = 6_000_000;
const MAX_SIDE = 2048;

function fromBase64(b64: string): Uint8Array {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

function toBase64(bytes: Uint8Array): string {
  let bin = "";
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(bin);
}

/**
 * Check the real file type (JPEG magic bytes, not the claimed MIME type), enforce size limits,
 * then decode and re-encode. Re-encoding drops EXIF (including GPS), comments and anything
 * appended to the file. Large photos are shrunk so the longest side is at most 2048 px.
 */
export function cleanImage(base64: string): CleanImage {
  let raw: Uint8Array;
  try {
    raw = fromBase64(base64.replace(/^data:[^,]+,/, ""));
  } catch {
    throw new HttpError(400, "Photo is not valid base64");
  }
  return cleanJpeg(raw, MAX_IMAGE_BYTES);
}

/** The same checks and re-encode for a photo sent as raw bytes (the rover's multipart uploads). */
export function cleanJpeg(raw: Uint8Array, maxBytes: number): CleanImage {
  if (raw.length > maxBytes) throw new HttpError(413, "Photo is too large");
  if (raw.length < 4 || raw[0] !== 0xff || raw[1] !== 0xd8 || raw[2] !== 0xff) throw new HttpError(415, "Photo must be a JPEG");

  let img: { width: number; height: number; data: Uint8Array };
  try {
    img = decode(raw, { useTArray: true, formatAsRGBA: true, maxResolutionInMP: 40, maxMemoryUsageInMB: 512 });
  } catch {
    throw new HttpError(415, "Photo could not be read");
  }
  if (img.width < 32 || img.height < 32) throw new HttpError(400, "Photo is too small");

  const out = shrink(img);
  const bytes = new Uint8Array(encode({ width: out.width, height: out.height, data: out.data }, 85).data);
  return { bytes, base64: toBase64(bytes), width: out.width, height: out.height };
}

/** Box-filter downscale by a whole factor until the longest side fits MAX_SIDE. */
function shrink(img: { width: number; height: number; data: Uint8Array }) {
  const f = Math.ceil(Math.max(img.width, img.height) / MAX_SIDE);
  if (f <= 1) return img;
  const width = Math.floor(img.width / f);
  const height = Math.floor(img.height / f);
  const data = new Uint8Array(width * height * 4);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      let r = 0, g = 0, b = 0;
      for (let dy = 0; dy < f; dy++) {
        for (let dx = 0; dx < f; dx++) {
          const i = ((y * f + dy) * img.width + (x * f + dx)) * 4;
          r += img.data[i];
          g += img.data[i + 1];
          b += img.data[i + 2];
        }
      }
      const n = f * f;
      const o = (y * width + x) * 4;
      data[o] = r / n;
      data[o + 1] = g / n;
      data[o + 2] = b / n;
      data[o + 3] = 255;
    }
  }
  return { width, height, data };
}

/** The overlay PNG is at most ~3 MB; a little room on top. */
export const MAX_OVERLAY_BYTES = 4_000_000;
const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
/** Chunks that make up the picture. Everything else (text, dates, profiles, EXIF) is dropped. */
const KEEP_CHUNKS = new Set(["IHDR", "PLTE", "tRNS", "IDAT", "IEND"]);

/**
 * The weed overlay as the phone sends it back on Save. It came from our weed service, but by then
 * it is just bytes from a phone: check it is a well-formed PNG within limits, and rebuild it from
 * its image chunks only, so no metadata or appended data is stored. (We can't decode and re-encode
 * PNG here: there is no PNG decoder that runs on EAS Hosting without native code.)
 */
export function cleanOverlay(base64: string): Uint8Array {
  let raw: Uint8Array;
  try {
    raw = fromBase64(base64.replace(/^data:[^,]+,/, ""));
  } catch {
    throw new HttpError(400, "Overlay is not valid base64");
  }
  if (raw.length > MAX_OVERLAY_BYTES) throw new HttpError(413, "Overlay is too large");
  if (raw.length < 8 || PNG_SIGNATURE.some((b, i) => raw[i] !== b)) throw new HttpError(415, "Overlay must be a PNG");

  const view = new DataView(raw.buffer, raw.byteOffset, raw.byteLength);
  const parts: Uint8Array[] = [raw.subarray(0, 8)];
  let pos = 8;
  let first = true;
  let ended = false;
  while (pos + 12 <= raw.length) {
    const len = view.getUint32(pos);
    const type = String.fromCharCode(...raw.subarray(pos + 4, pos + 8));
    const end = pos + 12 + len;
    if (!/^[A-Za-z]{4}$/.test(type) || end > raw.length) break;
    if (first && type !== "IHDR") break;
    if (first) {
      const w = view.getUint32(pos + 8);
      const h = view.getUint32(pos + 12);
      if (len !== 13 || w < 1 || h < 1 || w > 4096 || h > 4096) break;
    }
    first = false;
    if (KEEP_CHUNKS.has(type)) parts.push(raw.subarray(pos, end));
    pos = end;
    if (type === "IEND") {
      ended = true;
      break;
    }
  }
  if (!ended || parts.length < 3) throw new HttpError(415, "Overlay could not be read");

  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let o = 0;
  for (const p of parts) {
    out.set(p, o);
    o += p.length;
  }
  return out;
}
