import { ApiError } from "./api.ts";

/** Photos already come smaller than this from any phone. */
const MAX_FILE = 25 * 1024 * 1024, MIN_SIDE = 200;
const MAX_BYTES = 380_000;

/** Shrinks a photo and redraws it, which also removes hidden details such as where it was taken. Returns base64 JPEG. */
export async function shrinkPhoto(file: File): Promise<string> {
  if (file.size > MAX_FILE) throw new ApiError("bigPhoto");
  let image: ImageBitmap;
  try { image = await createImageBitmap(file); } catch { throw new ApiError("bad_photo"); }
  if (Math.min(image.width, image.height) < MIN_SIDE) { image.close(); throw new ApiError("smallPhoto"); }
  const scale = Math.min(1, 1280 / Math.max(image.width, image.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(image.width * scale));
  canvas.height = Math.max(1, Math.round(image.height * scale));
  const pen = canvas.getContext("2d")!;
  pen.fillStyle = "#fff";
  pen.fillRect(0, 0, canvas.width, canvas.height);
  pen.drawImage(image, 0, 0, canvas.width, canvas.height);
  image.close();
  for (const quality of [0.72, 0.55, 0.4, 0.25]) {
    const data = canvas.toDataURL("image/jpeg", quality).split(",")[1]!;
    if (data.length * 0.75 <= MAX_BYTES) return data;
  }
  throw new ApiError("bad_photo");
}
export const photoUrl = (base64: string) => `data:image/jpeg;base64,${base64}`;
