// Joins every database file, in the right order, into one to paste into Supabase.
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";

const files = [...readdirSync("supabase/migrations").sort().map((f) => `migrations/${f}`), "places.sql", "schedule.sql"];
mkdirSync("private", { recursive: true });
// "begin" and "commit" mean a mistake leaves nothing half done.
writeFileSync("private/setup.sql", `begin;\n${files.map((f) => `-- ${f}\n${readFileSync(`supabase/${f}`, "utf8")}`).join("\n")}\ncommit;\n`);
console.log(`Saved private/setup.sql from: ${files.join(", ")}`);
