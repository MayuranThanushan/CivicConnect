// Runs every check. Types, database tests and the build do not depend on each other, so they run together with the browser journeys.
import { spawn } from "node:child_process";
import { readdirSync, readFileSync } from "node:fs";
import { gzipSync } from "node:zlib";

const run = (name, command) => new Promise((done) => {
  let out = "";
  const p = spawn(command, { shell: true });
  p.stdout.on("data", (d) => (out += d)); p.stderr.on("data", (d) => (out += d));
  p.on("close", (code) => { console.log(`${code ? "FAIL" : "ok  "} ${name}`); if (code) console.log(out); done(!code); });
});
const results = await Promise.all([
  run("types", "npx tsc --noEmit"), run("database and server tests", "npx vitest run"),
  run("build", "npx vite build --logLevel warn"), run("browser journeys", "npx playwright test")]);
if (results[2]) {
  const size = (part) => readdirSync("dist/assets").filter((f) => f.startsWith(part)).reduce((n, f) => { const b = readFileSync(`dist/assets/${f}`); return n + (f.endsWith("woff2") ? b.length : gzipSync(b).length); }, 0);
  const base = size("index-") + size("anek-latin"), map = size("beyond-") + size("MapPicker-");
  // What a phone fetches for the first page in each language, and then for the map in the report form.
  for (const [lang, fonts] of [["English", ["board-sinhala", "board-tamil"]], ["Sinhala", ["yaldevi-sinhala", "board-tamil"]], ["Tamil", ["anek-tamil", "board-sinhala"]]]) {
    const first = base + fonts.reduce((n, f) => n + size(f), 0), ok = first < 300_000;
    console.log(`${ok ? "ok  " : "FAIL"} first page in ${lang}: ${Math.round(first / 1000)} KB (limit 300), then ${Math.round(map / 1000)} KB for the map`);
    results.push(ok);
  }
}
process.exit(results.every(Boolean) ? 0 : 1);
