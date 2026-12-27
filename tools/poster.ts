// npm run poster -- https://your-site.example                          general poster
// npm run poster -- https://your-site.example 6.87470,79.86060 "Market"  poster for one place
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import QRCode from "qrcode";

const [site, spot, label = ""] = process.argv.slice(2);
if (!site || !/^https:\/\/[^\s#]+$/.test(site) || (spot && !/^\d+\.\d+,\d+\.\d+$/.test(spot))) {
  console.error('Use: npm run poster -- https://your-site.example [latitude,longitude] ["Place name"]');
  process.exit(1);
}
const link = `${site.replace(/\/$/, "")}/#/report${spot ? `/${spot}` : ""}`;
const safe = (s: string) => s.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);
const qr = await QRCode.toString(link, { type: "svg", errorCorrectionLevel: "Q", margin: 2 });
const font = (name: string, range: string) => `@font-face{font-family:Anek;font-weight:400 800;unicode-range:${range};src:url(data:font/woff2;base64,${readFileSync(new URL(`../src/fonts/${name}.woff2`, import.meta.url)).toString("base64")})}`;
const logo = readFileSync(new URL("../public/icon.svg", import.meta.url), "utf8");
const html = `<!doctype html><html lang="en"><meta charset="utf-8"><title>CivicConnect poster</title><style>
${font("anek-latin", "U+0-FF,U+2013-2026")}${font("anek-tamil", "U+B80-BFF")}${font("yaldevi-sinhala", "U+D80-DFF,U+200C-200D")}
@page{size:A4;margin:0}*{box-sizing:border-box;margin:0}body{width:210mm;height:296mm;padding:14mm;background:#ff6a13;color:#17181a;font:500 14pt/1.35 Anek,"Nirmala UI",sans-serif;display:flex;flex-direction:column;gap:8mm;print-color-adjust:exact;-webkit-print-color-adjust:exact}
.board{background:#fff;border:1.6mm solid #17181a;border-radius:5mm;padding:8mm 10mm}h1{font-size:31pt;line-height:1.25;font-weight:700}h1:last-child{font-size:40pt;font-weight:800}
.scan{flex:1;display:flex;gap:10mm;align-items:center}.qr{flex:none;width:92mm;background:#fff;border-radius:5mm;padding:3mm}.qr svg{display:block;width:100%;height:auto}.scan p+p{margin-top:5mm}.place{font-size:20pt;font-weight:800;line-height:1.15}
.foot{display:flex;gap:4mm;align-items:center;border-top:1mm dashed #17181a;padding-top:6mm;font-size:12pt}.foot svg{width:14mm;height:14mm;flex:none}.foot b{font-size:18pt;display:block;line-height:1.1}</style>
<div class="board"><h1 lang="si">ඔබේ ප්‍රදේශයේ ගැටලුවක්ද?</h1><h1 lang="ta">உங்கள் பகுதியில் பிரச்சினையா?</h1><h1>Problem in your area?</h1></div>
<div class="scan"><div class="qr">${qr}</div><div>${label ? `<p class="place">${safe(label)}</p>` : ""}<p lang="si">ස්කෑන් කර දන්වන්න. ගිණුමක් අවශ්‍ය නැත.</p><p lang="ta">ஸ்கேன் செய்து தெரிவியுங்கள். கணக்கு தேவையில்லை.</p><p>Roads, lights, drains, garbage and more. Scan to report it and follow the fix. No account needed.</p></div></div>
<div class="foot">${logo}<div><b>CivicConnect</b>${safe(site)}. Independent project. Not for emergencies.</div></div></html>`;
mkdirSync("posters", { recursive: true });
const file = `posters/poster${label ? `-${label.toLowerCase().replace(/[^a-z0-9]+/g, "-")}` : spot ? `-${spot.replace(",", "_")}` : ""}.html`;
writeFileSync(file, html);
console.log(`Saved ${file}. Open it in a browser and print. It leads to ${link}`);
