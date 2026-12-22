/**
 * A link taken from stored data, safe to put in an <a href>. Only https web addresses pass: React 18 still
 * follows `javascript:` links, so a field one member can write (a map link, a contract file) could otherwise
 * run code in the browser of whoever clicks it, such as the office admin.
 */
export function safeHref(url: unknown): string | undefined {
  if (typeof url !== "string") return undefined;
  const s = url.trim();
  return /^https:\/\/[^\s/?#]+[^\s]*$/i.test(s) ? s : undefined;
}
