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
  if (raw.length > MAX_IMAGE_BYTES) throw new HttpError(413, "Photo is too large");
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
