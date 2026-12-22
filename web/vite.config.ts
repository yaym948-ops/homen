import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { defineConfig, type Plugin } from "vite";
import react from "@vitejs/plugin-react";

/* Link previews (WhatsApp, X, Telegram) read the page's fixed header, which can't change per listing
 * without a server. So the pages a broker sends to clients (/l/ listing, /o/ office, /c/ client page)
 * get their own copy of index.html with a plain header that never mentions homeN, and
 * firebase.json serves that copy for those paths. */
const SHARE_PAGES: { file: string; title: string; desc: string }[] = [
  { file: "l.html", title: "عرض عقاري", desc: "الصور والمواصفات والتواصل مع المعلن." },
  { file: "o.html", title: "عروض عقارية", desc: "كل عروض المكتب في صفحة واحدة، مع التواصل المباشر." },
  { file: "c.html", title: "عروض مختارة لك", desc: "العروض المناسبة لطلبك في صفحة واحدة، وتتحدّث وحدها." },
];

const attr = (s: string) => s.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

export function plainHeader(html: string, title: string, desc: string, check = true): string {
  const out = html
    .replace(/<title>[^<]*<\/title>/, () => `<title>${attr(title)}</title>`)
    .replace(/<meta name="description"[^>]*>/, () => `<meta name="description" content="${attr(desc)}" />`)
    .replace(/\s*<meta property="og:site_name"[^>]*>/, "")
    .replace(/<meta property="og:title"[^>]*>/, () => `<meta property="og:title" content="${attr(title)}" />`)
    .replace(/<meta property="og:description"[^>]*>/, () => `<meta property="og:description" content="${attr(desc)}" />`)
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
  let out = plainHeader(html, o.name, `الصور والمواصفات والتواصل المباشر مع ${o.name}.`, false)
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
    closeBundle() {
      const html = readFileSync(resolve(outDir, "index.html"), "utf8");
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

export default defineConfig({ plugins: [react(), sharePages()] });
