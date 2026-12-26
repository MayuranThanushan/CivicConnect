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
  const bytes = readdirSync("dist/assets").filter((f) => !f.startsWith("Staff")).reduce((n, f) => n + gzipSync(readFileSync(`dist/assets/${f}`)).length, 0);
  const ok = bytes < 300_000;
  console.log(`${ok ? "ok  " : "FAIL"} resident download ${Math.round(bytes / 1000)} KB (limit 300)`);
  results.push(ok);
}
process.exit(results.every(Boolean) ? 0 : 1);
