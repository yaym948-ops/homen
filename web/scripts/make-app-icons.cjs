/**
 * Makes the installed-app pictures from public/brand/homen-app-icon.svg and the launch screen in index.html:
 *   icon-192/512.png (full square), icon-maskable-192/512.png (house inside Android's safe circle),
 *   apple-touch-icon.png, favicon.svg, and the iPhone launch pictures public/splash/*.png (light and dark)
 *   with their <link> tags written into index.html between the splash markers.
 * Run from web/: node scripts/make-app-icons.cjs   (needs Playwright with Chromium)
 */
const fs = require("fs");
const path = require("path");
const { chromium } = require("playwright");

const WEB = path.join(__dirname, "..");
const PUB = path.join(WEB, "public");
const icon = fs.readFileSync(path.join(PUB, "brand/homen-app-icon.svg"), "utf8");
// Android crops maskable icons to a circle 80% wide: shrink the house to sit inside it.
const maskable = icon.replace("scale(1.12)", "scale(0.92)");
// Browser tab: the same picture with rounded corners.
const favicon = icon.replace('<rect width="64" height="64" fill="#0B0B0C"/><rect width="64" height="64" fill="url(#g)"/>', '<rect width="64" height="64" rx="14" fill="#0B0B0C"/><rect width="64" height="64" rx="14" fill="url(#g)"/>');

// iPhones (portrait, CSS size and pixel ratio). iOS shows the launch picture whose size matches the phone exactly.
const PHONES = [
  [440, 956, 3], [402, 874, 3], [430, 932, 3], [393, 852, 3], [428, 926, 3], [390, 844, 3],
  [414, 896, 3], [375, 812, 3], [360, 780, 3], [414, 896, 2], [375, 667, 2], [320, 568, 2],
];

(async () => {
  const b = await chromium.launch();
  const png = async (svg, size, file) => {
    const p = await b.newPage({ viewport: { width: size, height: size } });
    await p.setContent(`<style>html,body{margin:0}svg{display:block;width:${size}px;height:${size}px}</style>${svg}`);
    await p.screenshot({ path: path.join(PUB, file), omitBackground: false });
    await p.close();
  };
  await png(icon, 192, "icon-192.png");
  await png(icon, 512, "icon-512.png");
  await png(maskable, 192, "icon-maskable-192.png");
  await png(maskable, 512, "icon-maskable-512.png");
  await png(icon, 180, "apple-touch-icon.png");
  fs.writeFileSync(path.join(PUB, "favicon.svg"), favicon);

  // Launch pictures: the launch screen of index.html, still (no loading bar).
  const html = fs.readFileSync(path.join(WEB, "index.html"), "utf8");
  const css = html.match(/<style id="boot-css">([\s\S]*?)<\/style>/)[1];
  const boot = html.match(/<div class="boot" data-boot>[\s\S]*?<div class="boot-bar"><i><\/i><\/div><\/div>/)[0];
  fs.mkdirSync(path.join(PUB, "splash"), { recursive: true });
  const links = [];
  for (const [w, h, d] of PHONES) {
    for (const mode of ["light", "dark"]) {
      const name = `splash/${w * d}x${h * d}-${mode}.png`;
      const p = await b.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: d });
      await p.setContent(`<html class="${mode === "dark" ? "dark" : ""}"><head><style>${css} html,body{margin:0} .boot{display:flex !important} .boot-bar{display:none}</style></head><body>${boot}</body></html>`);
      await p.screenshot({ path: path.join(PUB, name) });
      await p.close();
      links.push(`    <link rel="apple-touch-startup-image" href="/${name}" media="(device-width: ${w}px) and (device-height: ${h}px) and (-webkit-device-pixel-ratio: ${d}) and (orientation: portrait) and (prefers-color-scheme: ${mode})" />`);
    }
  }
  const out = html.replace(/ *<!-- splash:start -->[\s\S]*?<!-- splash:end -->/, `    <!-- splash:start -->\n${links.join("\n")}\n    <!-- splash:end -->`);
  fs.writeFileSync(path.join(WEB, "index.html"), out);
  await b.close();
  console.log(`icons + ${links.length} launch pictures`);
})();
