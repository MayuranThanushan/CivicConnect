// Turns the whole "app" schema into one encrypted file, and back.
import { createCipheriv, createDecipheriv, randomBytes, scryptSync } from "node:crypto";
import { gunzipSync, gzipSync } from "node:zlib";

export type Query = (sql: string, params?: unknown[]) => Promise<Record<string, any>[]>;
// Parents before children, so everything can be put back in this order.
const TABLES = ["settings", "holidays", "districts", "councils", "departments", "categories", "citizens", "staff", "issues", "reports", "photos", "messages", "events", "notices", "alerts_read", "notes", "rounds", "storms", "voices"];
// Who wants alerts belongs to sign-in accounts, which are not in a backup either.
const LEFT_OUT = ["contact", "outbox", "push", "follows"];
const MAGIC = Buffer.from("CIVIC1");

export async function dump(query: Query): Promise<string[]> {
  await query("begin isolation level repeatable read read only");
  try {
    const found = (await query("select tablename from pg_tables where schemaname = 'app'")).map((r) => r.tablename).filter((t) => !LEFT_OUT.includes(t)).sort();
    if (found.join() !== [...TABLES].sort().join()) throw new Error(`This backup tool does not match the database. Tables found: ${found.join(", ")}`);
    // Scrambled network addresses are left out: we promise to keep them for one day only.
    const lines: string[] = [];
    for (const table of TABLES) {
      // A report that was joined to another comes after that one, so it finds it when it is put back.
      if (table !== "photos") { for (const r of await query(`select (to_jsonb(t) - 'ip_hash')::text as line from app.${table} t${table === "issues" ? " order by merged_into nulls first" : ""}`)) lines.push(`${table} ${r.line}`); continue; }
      for (let last = "00000000-0000-0000-0000-000000000000"; ;) {
        const rows = await query("select id, row_to_json(t)::text as line from app.photos t where id > $1 order by id limit 40", [last]);
        if (rows.length === 0) break;
        for (const r of rows) lines.push(`photos ${r.line}`);
        last = rows.at(-1)!.id;
      }
    }
    return lines;
  } finally { await query("rollback"); }
}

/** Only into a database that holds no reports, so live data can never be overwritten. */
export async function load(query: Query, lines: string[]) {
  await query("begin");
  try {
    await query(`lock table ${TABLES.map((t) => `app.${t}`).join(", ")}`);
    if ((await query("select 1 from app.issues limit 1")).length) throw new Error("This database already holds reports. Restore only into a new, empty one.");
    await query(`truncate ${[...TABLES, ...LEFT_OUT].map((t) => `app.${t}`).join(", ")} restart identity`);
    for (const line of lines) {
      const table = line.slice(0, line.indexOf(" "));
      if (!TABLES.includes(table)) throw new Error("The backup file is damaged.");
      await query(`insert into app.${table} overriding system value select * from json_populate_record(null::app.${table}, $1::json)`, [line.slice(table.length + 1)]);
    }
    for (const t of ["events", "messages"]) await query(`select setval(pg_get_serial_sequence('app.${t}', 'id'), coalesce((select max(id) from app.${t}), 1))`);
    await query("commit");
  } catch (e) { await query("rollback"); throw e; }
}

const key = (password: string, salt: Buffer) => {
  if (password.length < 12) throw new Error("BACKUP_PASSWORD must have at least 12 characters.");
  return scryptSync(password, salt, 32, { N: 2 ** 16, maxmem: 2 ** 27 });
};
export function seal(lines: string[], password: string) {
  const salt = randomBytes(16), iv = randomBytes(12), cipher = createCipheriv("aes-256-gcm", key(password, salt), iv);
  const body = Buffer.concat([cipher.update(gzipSync(lines.join("\n"))), cipher.final()]);
  return Buffer.concat([MAGIC, salt, iv, cipher.getAuthTag(), body]);
}
export function open(file: Buffer, password: string): string[] {
  if (!file.subarray(0, 6).equals(MAGIC)) throw new Error("This is not a CivicConnect backup.");
  const plain = createDecipheriv("aes-256-gcm", key(password, file.subarray(6, 22)), file.subarray(22, 34));
  plain.setAuthTag(file.subarray(34, 50));
  let zipped: Buffer;
  try { zipped = Buffer.concat([plain.update(file.subarray(50)), plain.final()]); } catch { throw new Error("Wrong password, or the file is damaged."); }
  return gunzipSync(zipped).toString().split("\n");
}
