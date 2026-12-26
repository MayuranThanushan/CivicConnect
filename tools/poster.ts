// npm run poster -- https://your-site.example                          general poster
// npm run poster -- https://your-site.example 6.87470,79.86060 "Market"  poster for one place
import { mkdirSync, writeFileSync } from "node:fs";
import QRCode from "qrcode";

const [site, spot, label = ""] = process.argv.slice(2);
if (!site || !/^https:\/\/[^\s#]+$/.test(site) || (spot && !/^\d+\.\d+,\d+\.\d+$/.test(spot))) {
  console.error('Use: npm run poster -- https://your-site.example [latitude,longitude] ["Place name"]');
  process.exit(1);
}
const link = `${site.replace(/\/$/, "")}/#/report${spot ? `/${spot}` : ""}`;
const safe = (s: string) => s.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);
const qr = await QRCode.toString(link, { type: "svg", errorCorrectionLevel: "Q", margin: 2 });
const html = `<!doctype html><html lang="en"><meta charset="utf-8"><title>CivicConnect poster</title><style>
@page{size:A4;margin:14mm}body{font-family:"Segoe UI","Nirmala UI","Noto Sans Sinhala","Noto Sans Tamil",sans-serif;text-align:center;color:#14262b;margin:0}
h1{font-size:30pt;line-height:1.3;margin:0 0 4mm}h1+h1{font-size:25pt}svg{width:92mm;height:92mm}p{font-size:14pt;margin:3mm 0}.place{font-weight:700}.small{font-size:10.5pt;color:#4d6067}</style>
<h1 lang="si">ඔබේ ප්‍රදේශයේ ගැටලුවක්ද?</h1><h1 lang="ta">உங்கள் பகுதியில் பிரச்சினையா?</h1><h1>Problem in your area?</h1>
${qr}<p class="place">${safe(label)}</p>
<p lang="si">ස්කෑන් කර දන්වන්න. ගිණුමක් අවශ්‍ය නැත.</p><p lang="ta">ஸ்கேன் செய்து தெரிவியுங்கள். கணக்கு தேவையில்லை.</p><p>Roads, lights, drains, garbage and more. Scan to report it and follow the fix. No account needed.</p>
<p class="small">Independent project. Not for emergencies. ${safe(site)}</p></html>`;
mkdirSync("posters", { recursive: true });
const file = `posters/poster${label ? `-${label.toLowerCase().replace(/[^a-z0-9]+/g, "-")}` : spot ? `-${spot.replace(",", "_")}` : ""}.html`;
writeFileSync(file, html);
console.log(`Saved ${file}. Open it in a browser and print. It leads to ${link}`);
