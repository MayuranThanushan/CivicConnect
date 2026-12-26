// npm run backup            saves an encrypted copy into backups/
// npm run restore -- FILE   puts a copy into a new, empty database
import { mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import pg from "pg";
import { dump, load, open, seal } from "./backup-core.ts";

const { DATABASE_URL, DATABASE_CA, BACKUP_PASSWORD } = process.env;
if (!DATABASE_URL || !DATABASE_CA || !BACKUP_PASSWORD) throw new Error("Fill in .env.backup first. See docs/DEPLOY.md.");
const [action, file] = process.argv.slice(2);
const db = new pg.Client({ connectionString: DATABASE_URL, ssl: { ca: readFileSync(DATABASE_CA, "utf8") } });
const query = async (sql: string, params?: unknown[]) => (await db.query(sql, params)).rows;
await db.connect();
try {
  if (action === "save") {
    const lines = await dump(query), name = `backups/civicconnect-${new Date().toISOString().slice(0, 16).replace(":", "")}.backup`;
    mkdirSync("backups", { recursive: true });
    writeFileSync(name, seal(lines, BACKUP_PASSWORD), { flag: "wx" });
    // Read it back, so a bad file is noticed today and not on the day it is needed.
    if (open(readFileSync(name), BACKUP_PASSWORD).length !== lines.length) throw new Error("The saved file could not be read back.");
    const count = (t: string) => lines.filter((l) => l.startsWith(`${t} `)).length;
    console.log(`Saved ${name}: ${count("issues")} jobs, ${count("photos")} photos, ${count("events")} log entries.`);
    const old = readdirSync("backups").filter((f) => f.endsWith(".backup") && Date.now() - statSync(`backups/${f}`).mtimeMs > 90 * 864e5);
    if (old.length) console.log(`Delete these copies, now older than 90 days, as the privacy notice promises: ${old.join(", ")}`);
  } else if (action === "restore" && file) {
    const lines = open(readFileSync(file), BACKUP_PASSWORD);
    await load(query, lines);
    console.log(`Restored ${lines.length} records. Now add the staff sign-in accounts again; see docs/DEPLOY.md.`);
  } else console.log("Use: npm run backup   or   npm run restore -- backups/FILE");
} finally { await db.end(); }
