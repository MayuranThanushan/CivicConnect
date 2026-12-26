// Joins every database file, in the right order, into one to paste into Supabase.
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";

const [first, ...rest] = readdirSync("supabase/migrations").sort();
const files = [`migrations/${first}`, "pilot.sql", ...rest.map((f) => `migrations/${f}`), "schedule.sql"];
mkdirSync("private", { recursive: true });
// "begin" and "commit" mean a mistake leaves nothing half done.
writeFileSync("private/setup.sql", `begin;\n${files.map((f) => `-- ${f}\n${readFileSync(`supabase/${f}`, "utf8")}`).join("\n")}\ncommit;\n`);
console.log(`Saved private/setup.sql from: ${files.join(", ")}`);
