/**
 * A property's location link. Offices paste whatever their phone's share sheet gives them:
 * a maps link, a whole «Dropped pin … https://…» message, or bare coordinates.
 */
export const MAX_MAP_URL = 500;

/** "" for nothing, the cleaned link, or null when the text holds no usable link. */
export function cleanMapUrl(input: string): string | null {
  const s = (input || "").trim();
  if (!s) return "";
  const coords = s.match(/^(-?\d{1,2}(?:\.\d+)?)\s*[,،]\s*(-?\d{1,3}(?:\.\d+)?)$/);
  if (coords) {
    const lat = Number(coords[1]), lng = Number(coords[2]);
    if (Math.abs(lat) <= 90 && Math.abs(lng) <= 180) return `https://www.google.com/maps?q=${lat},${lng}`;
    return null;
  }
  const m = s.match(/https?:\/\/[^\s<>"']+/i);
  if (!m) return null;
  const raw = m[0].replace(/[),.،]+$/, "");
  let url: URL;
  try { url = new URL(raw); } catch { return null; }
  if (url.protocol !== "https:" && url.protocol !== "http:") return null;
  url.protocol = "https:";
  const out = url.toString();
  return out.length <= MAX_MAP_URL ? out : null;
}
