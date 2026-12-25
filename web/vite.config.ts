import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { defineConfig, type Plugin } from "vite";
import react from "@vitejs/plugin-react";

/* Link previews (WhatsApp, X, Telegram) read the page's fixed header, which can't change per listing
 * without a server. So the pages a broker sends to clients (/l/ listing, /o/ office, /c/ client page)
 * get their own copy of index.html with a plain header that never mentions homeN, and
 * firebase.json serves that copy for those paths. */
const SHARE_PAGES: { file: string; title: string; desc: string }[] = [
  { file: "l.html", title: "عرض عقاري", desc: "" },
  { file: "o.html", title: "عروض عقارية", desc: "كل عروض المكتب في صفحة واحدة، مع التواصل المباشر." },
  { file: "c.html", title: "عروض مختارة لك", desc: "العروض المناسبة لطلبك في صفحة واحدة، وتتحدّث وحدها." },
];

const attr = (s: string) => s.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

export function plainHeader(html: string, title: string, desc: string, check = true): string {
  const out = html
    .replace(/<title>[^<]*<\/title>/, () => `<title>${attr(title)}</title>`)
    // No description given: none at all, so the preview shows the title alone rather than a stock sentence.
    .replace(/\s*<meta name="description"[^>]*>/, () => (desc ? `\n    <meta name="description" content="${attr(desc)}" />` : ""))
    .replace(/\s*<meta property="og:site_name"[^>]*>/, "")
    .replace(/<meta property="og:title"[^>]*>/, () => `<meta property="og:title" content="${attr(title)}" />`)
    .replace(/\s*<meta property="og:description"[^>]*>/, () => (desc ? `\n    <meta property="og:description" content="${attr(desc)}" />` : ""))
    // No preview picture: the chat already shows the card's own image, and a second picture would only repeat
    // or contradict it. Nor the app icon, which some apps show when a page has no picture.
    .replace(/\s*<meta property="og:image(:width|:height)?"[^>]*>/g, "")
    .replace(/<meta name="twitter:card" content="[^"]*"/, '<meta name="twitter:card" content="summary"')
    .replace(/\s*<link rel="(icon|apple-touch-icon)"[^>]*>/g, "")
    .replace(/<meta name="apple-mobile-web-app-title"[^>]*>/, () => `<meta name="apple-mobile-web-app-title" content="${attr(title)}" />`)
    .replace(/<!-- Link previews[^>]*-->/, "<!-- Link previews: a plain header for pages sent to clients (see vite.config.ts). -->");
  if (check && /homen/i.test(out.replace(/https:\/\/homen1\.web\.app/g, "").replace(/<svg[\s\S]*?<\/svg>/g, "").replace(/(href|src)="[^"]*"/g, "").replace(/homen-theme/g, "").replace(/<!--[\s\S]*?-->/g, "")))
    throw new Error(`share page ${title} still mentions homeN`);
  return out;
}

/** An office's own header: its name as the preview title and site name, and its logo as the picture when it has one. */
interface Office { cid: string; name: string; slug?: string; logo?: string }
function officeHeader(html: string, o: Office, image?: string): string {
  let out = plainHeader(html, o.name, "", false)
    .replace(/(<meta property="og:locale")/, (m) => `<meta property="og:site_name" content="${attr(o.name)}" />\n    ${m}`);
  // The office logo, when it has one, is the small picture beside the name (and the tab icon).
  if (image) out = out.replace(/(<meta property="og:locale"[^>]*>)/, (m) => `${m}\n    <meta property="og:image" content="https://homen1.web.app/${image}" />`)
    .replace(/(<link rel="manifest")/, (m) => `<link rel="icon" href="/${image}" />\n    ${m}`);
  return out;
}

function sharePages(): Plugin {
  let outDir = "dist";
  let root = ".";
  return {
    name: "share-pages",
    apply: "build",
    configResolved(c) { root = c.root; outDir = resolve(c.root, c.build.outDir); },
    // The point of the light entry: the app's Firebase set-up and sign-in must not load up front.
    generateBundle(_, bundle) {
      for (const c of Object.values(bundle)) {
        if (c.type !== "chunk") continue;
        const ids = Object.keys(c.modules);
        const app = ids.find((id) => /\/src\/lib\/(firebase|session)\.tsx?$/.test(id));
        if (app) throw new Error(`visitor pages: ${c.fileName} includes the app's ${app.replace(/.*\/src\//, "src/")}`);
        if (c.isEntry && ids.some((id) => id.includes("/@firebase/auth/")))
          throw new Error(`visitor pages: sign-in is in the first download (${c.fileName})`);
      }
    },
    closeBundle() {
      // The light visitor entry's page (the share build), copied once per kind of link; then dropped.
      const built = resolve(outDir, SHARE_HTML);
      if (!existsSync(built)) return; // the build failed: its own error says why
      const html = readFileSync(built, "utf8");
      rmSync(built);
      // Both builds must talk to the same Firebase project: a build mode with no settings of its own falls back
      // to the demo project, and the visitor pages then wait forever on a database that isn't there.
      const project = (page: string) => {
        const entry = page.match(/src="\/(assets\/[^"]+\.js)"/)?.[1];
        return entry ? readFileSync(resolve(outDir, entry), "utf8").match(/VITE_FIREBASE_PROJECT_ID:"([^"]*)"/)?.[1] ?? "(default)" : "(no entry)";
      };
      const app = resolve(outDir, "index.html");
      if (existsSync(app)) {
        const [mine, theirs] = [project(html), project(readFileSync(app, "utf8"))];
        if (mine !== theirs) throw new Error(`visitor pages use Firebase project ${mine}, the app ${theirs}: build both in the same mode`);
      }
      for (const p of SHARE_PAGES) writeFileSync(resolve(outDir, p.file), plainHeader(html, p.title, p.desc));
      // Written by scripts/share-names.mjs at deploy time (absent in local builds).
      const names = resolve(root, "share-names.json");
      if (!existsSync(names)) return;
      const offices = JSON.parse(readFileSync(names, "utf8")) as Office[];
      mkdirSync(resolve(outDir, "s"), { recursive: true });
      for (const o of offices) {
        if (!/^[A-Za-z0-9-]{1,64}$/.test(o.cid)) continue;
        let image: string | undefined;
        const m = o.logo?.match(/^data:image\/(png|jpeg|webp);base64,(.+)$/);
        if (m) {
          image = `s/${o.cid}.${m[1] === "jpeg" ? "jpg" : m[1]}`;
          writeFileSync(resolve(outDir, image), Buffer.from(m[2], "base64"));
        }
        writeFileSync(resolve(outDir, "s", `${o.cid}.html`), officeHeader(html, o, image));
      }
    },
  };
}

/* The visitor pages are a second, light build (`HOMEN_ENTRY=share vite build`, after the app's, in the same
 * mode so it reads the same settings, .env.production included): its own entry
 * (src/share-main.tsx) and page, with firebase-share.ts and session-share.tsx swapped in for the app's
 * firebase.ts and session.tsx, so a link opened from WhatsApp loads the data layer only, not sign-in,
 * the device cache and the rest of the app. Its page is made from index.html with the entry swapped. */
const SHARE_HTML = "share.html";
const SWAP: Record<string, string> = { "/src/lib/firebase.ts": "/src/lib/firebase-share.ts", "/src/lib/session.tsx": "/src/lib/session-share.tsx" };
function shareEntry(): Plugin {
  return {
    name: "share-entry",
    enforce: "pre",
    async resolveId(source, importer, options) {
      if (!importer || !/\/(firebase|session)(\.tsx?)?$/.test(source)) return null;
      const r = await this.resolve(source, importer, { ...options, skipSelf: true });
      if (!r) return null;
      for (const [from, to] of Object.entries(SWAP)) if (r.id.endsWith(from) && !importer.endsWith(to)) return r.id.slice(0, -from.length) + to;
      return null;
    },
  };
}

export default defineConfig(() => {
  if (process.env.HOMEN_ENTRY !== "share") return { plugins: [react()] };
  const root = __dirname;
  const html = readFileSync(resolve(root, "index.html"), "utf8").replace('src="/src/main.tsx"', 'src="/src/share-main.tsx"');
  if (!html.includes("/src/share-main.tsx")) throw new Error("index.html: app entry not found");
  writeFileSync(resolve(root, SHARE_HTML), html);
  return {
    plugins: [react(), shareEntry(), sharePages()],
    build: { emptyOutDir: false, rollupOptions: { input: resolve(root, SHARE_HTML) } },
  };
});
