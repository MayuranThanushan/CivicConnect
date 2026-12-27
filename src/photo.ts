import { ApiError } from "./api.ts";

/** Photos already come smaller than this from any phone. */
const MAX_FILE = 25 * 1024 * 1024, MIN_SIDE = 200;
const MAX_BYTES = 380_000;
/** On a weak or saving connection a smaller photo gets through sooner, and still shows the problem. */
const weak = () => { const c = (navigator as { connection?: { saveData?: boolean; effectiveType?: string } }).connection; return Boolean(c?.saveData || /2g|3g/.test(c?.effectiveType ?? "")); };

/** A covered lens or a plain colour shows nobody anything. Looks at a tiny copy: hardly any difference between its lightest and darkest parts. */
function blank(from: HTMLCanvasElement) {
  const small = document.createElement("canvas"), side = 24;
  small.width = small.height = side;
  const pen = small.getContext("2d", { willReadFrequently: true })!;
  pen.drawImage(from, 0, 0, side, side);
  const { data } = pen.getImageData(0, 0, side, side), light: number[] = [];
  for (let i = 0; i < data.length; i += 4) light.push(0.3 * data[i]! + 0.6 * data[i + 1]! + 0.1 * data[i + 2]!);
  light.sort((a, b) => a - b);
  const at = (part: number) => light[Math.floor((light.length - 1) * part)]!;
  return at(0.98) - at(0.02) < 8;
}

/** Shrinks a photo and redraws it, which also removes hidden details such as where it was taken. Returns base64 JPEG. */
export async function shrinkPhoto(file: File): Promise<string> {
  if (file.size > MAX_FILE) throw new ApiError("bigPhoto");
  let image: ImageBitmap;
  try { image = await createImageBitmap(file); } catch { throw new ApiError("bad_photo"); }
  if (Math.min(image.width, image.height) < MIN_SIDE) { image.close(); throw new ApiError("smallPhoto"); }
  const [side, most] = weak() ? [960, 160_000] : [1280, MAX_BYTES];
  const scale = Math.min(1, side / Math.max(image.width, image.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(image.width * scale));
  canvas.height = Math.max(1, Math.round(image.height * scale));
  const pen = canvas.getContext("2d")!;
  pen.fillStyle = "#fff";
  pen.fillRect(0, 0, canvas.width, canvas.height);
  pen.drawImage(image, 0, 0, canvas.width, canvas.height);
  image.close();
  if (blank(canvas)) throw new ApiError("blankPhoto");
  let data = "";
  for (const quality of [0.72, 0.55, 0.4, 0.25]) {
    data = canvas.toDataURL("image/jpeg", quality).split(",")[1]!;
    if (data.length * 0.75 <= most) return data;
  }
  if (data.length * 0.75 <= MAX_BYTES) return data;
  throw new ApiError("bad_photo");
}
export const photoUrl = (base64: string) => `data:image/jpeg;base64,${base64}`;
