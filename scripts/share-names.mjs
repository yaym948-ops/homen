// Link previews with the office's own name. WhatsApp reads a page's fixed header, which can't change per
// listing without server functions; so at deploy time this reads each company's name (and logo), writes
// web/share-names.json for the web build to make one small header page per office (see web/vite.config.ts),
// and adds Hosting rewrites that serve that page for the office's listing (/l/{cid}_…) and office (/o/…) links.
// If Firestore can't be read, nothing changes and the plain «عرض عقاري» header is used.
import { createRequire } from "node:module";
import { readFileSync, writeFileSync } from "node:fs";

const project = process.argv[2];
if (!project) throw new Error("usage: node scripts/share-names.mjs <projectId>");
const require = createRequire(new URL("../functions/package.json", import.meta.url));
const admin = require("firebase-admin");

const LOGO = /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/;
const ID = /^[A-Za-z0-9-]{1,64}$/;

try {
  admin.initializeApp({ projectId: project });
  const snap = await admin.firestore().collection("companies").select("name", "displayName", "officeSlug", "logoUrl", "suspended").get();
  const offices = [];
  for (const d of snap.docs) {
    const c = d.data();
    const name = String(c.displayName || c.name || "").trim().slice(0, 80);
    if (!ID.test(d.id) || !name || c.suspended) continue;
    const o = { cid: d.id, name };
    if (typeof c.officeSlug === "string" && /^[a-z0-9][a-z0-9-]{2,29}$/.test(c.officeSlug)) o.slug = c.officeSlug;
    if (typeof c.logoUrl === "string" && c.logoUrl.length < 400_000 && LOGO.test(c.logoUrl)) o.logo = c.logoUrl;
    offices.push(o);
  }
  writeFileSync("web/share-names.json", JSON.stringify(offices));

  // Before the plain /l/** and /o/** rewrites, so the office's own page wins.
  const fb = JSON.parse(readFileSync("firebase.json", "utf8"));
  const own = offices.flatMap((o) => [
    { source: `/l/${o.cid}_**`, destination: `/s/${o.cid}.html` },
    { source: `/o/${o.cid}`, destination: `/s/${o.cid}.html` },
    ...(o.slug ? [{ source: `/o/${o.slug}`, destination: `/s/${o.cid}.html` }] : []),
  ]);
  // After the sharePage function's /l/** (full deploy: it picks the office's header itself), before the static one.
  const at = fb.hosting.rewrites.findIndex((r) => r.source === "/l/**" && r.destination);
  fb.hosting.rewrites.splice(at < 0 ? 0 : at, 0, ...own);
  writeFileSync("firebase.json", JSON.stringify(fb, null, 2) + "\n");
  console.log(`Link previews: ${offices.length} offices with their own name (${offices.filter((o) => o.logo).length} with a logo)`);
} catch (e) {
  console.warn("::warning::Could not read office names for link previews; the plain header is used.", e?.message || e);
}
process.exit(0);
