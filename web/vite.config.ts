import { readFileSync, writeFileSync } from "node:fs";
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

const attr = (s: string) => s.replace(/&/g, "&amp;").replace(/"/g, "&quot;");

export function plainHeader(html: string, title: string, desc: string): string {
  const out = html
    .replace(/<title>[^<]*<\/title>/, `<title>${title}</title>`)
    .replace(/<meta name="description"[^>]*>/, `<meta name="description" content="${attr(desc)}" />`)
    .replace(/\s*<meta property="og:site_name"[^>]*>/, "")
    .replace(/<meta property="og:title"[^>]*>/, `<meta property="og:title" content="${attr(title)}" />`)
    .replace(/<meta property="og:description"[^>]*>/, `<meta property="og:description" content="${attr(desc)}" />`)
    .replace(/<meta property="og:image" [^>]*>/, `<meta property="og:image" content="https://homen1.web.app/og-listing.jpg" />`)
    .replace(/<meta name="apple-mobile-web-app-title"[^>]*>/, `<meta name="apple-mobile-web-app-title" content="${attr(title)}" />`)
    .replace(/<!-- Link previews[^>]*-->/, "<!-- Link previews: a plain header for pages sent to clients (see vite.config.ts). -->");
  if (/homen/i.test(out.replace(/https:\/\/homen1\.web\.app/g, "").replace(/<svg[\s\S]*?<\/svg>/g, "").replace(/(href|src)="[^"]*"/g, "").replace(/homen-theme/g, "").replace(/<!--[\s\S]*?-->/g, "")))
    throw new Error(`share page ${title} still mentions homeN`);
  return out;
}

function sharePages(): Plugin {
  let outDir = "dist";
  return {
    name: "share-pages",
    apply: "build",
    configResolved(c) { outDir = resolve(c.root, c.build.outDir); },
    closeBundle() {
      const html = readFileSync(resolve(outDir, "index.html"), "utf8");
      for (const p of SHARE_PAGES) writeFileSync(resolve(outDir, p.file), plainHeader(html, p.title, p.desc));
    },
  };
}

export default defineConfig({ plugins: [react(), sharePages()] });
