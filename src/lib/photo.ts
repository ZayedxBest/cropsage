import { Asset } from "expo-asset";
import { Directory, File, Paths } from "expo-file-system";
import { ImageManipulator, SaveFormat } from "expo-image-manipulator";

/** Longest side sent to the server. The server re-encodes again and strips any metadata. */
const MAX_SIDE = 1600;

/**
 * Shrink and re-encode a photo to a JPEG and return it as base64. Re-encoding on the phone also
 * drops EXIF (including GPS) before the photo leaves the device.
 */
export async function preparePhoto(uri: string): Promise<string> {
  let image = await ImageManipulator.manipulate(uri).renderAsync();
  if (Math.max(image.width, image.height) > MAX_SIDE) {
    const ctx = ImageManipulator.manipulate(uri);
    ctx.resize(image.width >= image.height ? { width: MAX_SIDE } : { height: MAX_SIDE });
    image = await ctx.renderAsync();
  }
  const saved = await image.saveAsync({ format: SaveFormat.JPEG, compress: 0.8, base64: true });
  if (!saved.base64) throw new Error("Photo could not be read");
  return saved.base64;
}

const SAMPLES = {
  leaf: require("../../assets/images/sample-leaf.jpg"),
  field: require("../../assets/images/sample-field.jpg"),
};

/** "Use a sample photo": the bundled sample, ready to send. */
export async function samplePhoto(kind: "leaf" | "field"): Promise<string> {
  const asset = await Asset.fromModule(SAMPLES[kind]).downloadAsync();
  return preparePhoto(asset.localUri ?? asset.uri);
}

/** The current scan's photo as base64: the farmer's photo, or the sample when there is none. */
export function photoForScan(uri: string | null, kind: "leaf" | "field") {
  return uri ? preparePhoto(uri) : samplePhoto(kind);
}

/** Keep a copy of a check's photo in app storage (picker files live in a cache the system can clear). */
export async function keepPhoto(base64: string, checkId: string): Promise<string | null> {
  try {
    const dir = new Directory(Paths.document, "checks");
    if (!dir.exists) dir.create({ intermediates: true });
    const file = new File(dir, `${checkId}.jpg`);
    if (file.exists) file.delete();
    file.create();
    file.write(base64, { encoding: "base64" });
    return file.uri;
  } catch {
    return null;
  }
}

/** Delete every kept photo ("Clear my checks"). */
export function deleteKeptPhotos() {
  try {
    const dir = new Directory(Paths.document, "checks");
    if (dir.exists) dir.delete();
  } catch {}
}

/** A kept photo as base64, to upload it again if the first upload failed. */
export async function readKeptPhoto(uri: string): Promise<string | null> {
  try {
    const file = new File(uri);
    return file.exists ? await file.base64() : null;
  } catch {
    return null;
  }
}

/**
 * A photo the server already cleaned (a CropSager capture), as base64 for the expert debate.
 * In mock storage it comes inline as a data URL; otherwise it is a short-lived signed link.
 */
export async function photoFromUrl(url: string): Promise<string> {
  if (url.startsWith("data:")) return url.slice(url.indexOf(",") + 1);
  const dir = new Directory(Paths.cache, "rover");
  if (!dir.exists) dir.create({ intermediates: true });
  const file = new File(dir, "leaf.jpg");
  if (file.exists) file.delete();
  const saved = await File.downloadFileAsync(url, file);
  return preparePhoto(saved.uri);
}
