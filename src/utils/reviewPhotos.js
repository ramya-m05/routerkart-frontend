/* Photos for reviews: checked and shrunk in the browser before upload, so phone photos are quick to send. */

export const MAX_REVIEW_PHOTOS = 3;
export const MAX_PHOTO_BYTES = 5 * 1024 * 1024;
const TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);
const MAX_SIDE = 1600;

/** Why a chosen file can't be used, or "" when it can. */
export function photoProblem(file) {
  if (!file || !TYPES.has(file.type)) return "Photos must be JPG, PNG or WebP.";
  if (file.size > 25 * 1024 * 1024) return "That photo is too large.";
  return "";
}

/** At most 1600 px on the longer side, as JPEG. Falls back to the original if shrinking fails or doesn't help. */
export async function shrinkPhoto(file) {
  try {
    const bitmap = await createImageBitmap(file);
    const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    canvas.getContext("2d").drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    bitmap.close?.();
    const blob = await new Promise((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.85));
    if (blob && blob.size < file.size) {
      return new File([blob], file.name.replace(/\.\w+$/, "") + ".jpg", { type: "image/jpeg" });
    }
  } catch {
    /* use the original */
  }
  return file;
}
