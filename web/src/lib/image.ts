/**
 * A photo scaled down to `maxSide` px and encoded as a JPEG data URL no longer than `maxChars`
 * (quality steps down until it fits). Kept in Firestore, so it needs no file storage and draws
 * on a canvas without cross-origin limits.
 */
export async function jpegDataUrl(file: Blob, maxSide: number, maxChars: number): Promise<string> {
  const img = await createImageBitmap(file).catch(() => null);
  if (!img) throw new Error("تعذّرت قراءة الصورة؛ استخدم JPG أو PNG");
  for (const [side, q] of [[maxSide, 0.82], [maxSide, 0.7], [maxSide * 0.8, 0.65], [maxSide * 0.6, 0.6]] as const) {
    const k = Math.min(1, side / Math.max(img.width, img.height));
    const c = document.createElement("canvas");
    c.width = Math.round(img.width * k);
    c.height = Math.round(img.height * k);
    const g = c.getContext("2d")!;
    g.fillStyle = "#fff";
    g.fillRect(0, 0, c.width, c.height);
    g.drawImage(img, 0, 0, c.width, c.height);
    const url = c.toDataURL("image/jpeg", q);
    if (url.length <= maxChars) return url;
  }
  throw new Error("الصورة كبيرة جداً؛ جرّب صورة أخرى");
}

/** Card cover (small, on the listing) and full photo (for the ad image, in its own doc). */
export const THUMB = { side: 640, chars: 90_000 };
export const PHOTO = { side: 1280, chars: 700_000 };
