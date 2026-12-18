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

/**
 * Google Maps links inside free text (an ad pasted from WhatsApp or Haraj): maps.app.goo.gl, goo.gl/maps,
 * google.<tld>/maps, maps.google.<tld>, and Google's g.co/kgs short links.
 */
const MAP_LINK = /https?:\/\/(?:maps\.app\.goo\.gl|goo\.gl\/maps|(?:www\.)?google\.[a-z.]{2,6}\/maps|maps\.google\.[a-z.]{2,6}|g\.co\/kgs)[^\s<>"'،]*/giu;
const trimLink = (s: string) => s.replace(/[),.،؛!؟?]+$/u, "");

/** Splits text into plain parts and map links, in order (for showing each link as an icon). */
export function splitMapLinks(text: string): ({ text: string } | { map: string })[] {
  const out: ({ text: string } | { map: string })[] = [];
  let at = 0;
  for (const m of (text || "").matchAll(MAP_LINK)) {
    const link = trimLink(m[0]);
    const i = m.index ?? 0;
    if (i > at) out.push({ text: text.slice(at, i) });
    const url = cleanMapUrl(link);
    out.push(url ? { map: url } : { text: link });
    at = i + link.length;
  }
  if (at < (text || "").length) out.push({ text: text.slice(at) });
  return out;
}

/** The first Google Maps link in a text, cleaned; undefined when there is none. */
export function findMapLink(text: string): string | undefined {
  return splitMapLinks(text).map((p) => ("map" in p ? p.map : "")).find(Boolean);
}

/** Words that only label a location link («الموقع:», «اللوكيشن 👇»): a line left with just these is dropped. */
const LINK_LABEL = /^[\s\p{P}\p{S}\p{Extended_Pictographic}]*(?:ال)?(?:موقع|لوكيشن|لوكيشين|location|خريطة|الخريطه|على الخريطة|العنوان)?[\s\p{P}\p{S}\p{Extended_Pictographic}]*$/iu;

/** The text without its Google Maps links (and without lines that only introduced the link). */
export function stripMapLinks(text: string): string {
  const lines = (text || "").split(/\r?\n/);
  const out: string[] = [];
  lines.forEach((line) => {
    const parts = splitMapLinks(line);
    if (!parts.some((p) => "map" in p)) return void out.push(line);
    const rest = parts.map((p) => ("text" in p ? p.text : "")).join("").replace(/\s{2,}/g, " ").trim();
    // «اللوكيشن 👇» on the line before the link goes with it.
    while (out.length && out[out.length - 1].trim() && /\p{L}/u.test(out[out.length - 1]) && LINK_LABEL.test(out[out.length - 1])) out.pop();
    if (!LINK_LABEL.test(rest)) out.push(rest);
  });
  return out.join("\n").replace(/\n{3,}/g, "\n\n").trim();
}
