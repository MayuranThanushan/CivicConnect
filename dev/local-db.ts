// A free, local stand-in for Supabase's database. Development and tests only.
import { PGlite } from "@electric-sql/pglite";
import { readdirSync, readFileSync } from "node:fs";

const sql = (path: string) => readFileSync(new URL(`../supabase/${path}`, import.meta.url), "utf8");

// The parts of Supabase our SQL relies on, including its habit of letting
// everyone run new functions, so tests catch a forgotten "revoke".
const PLATFORM = `
create role anon nologin; create role authenticated nologin;
create schema auth;
create table auth.users (id uuid primary key default gen_random_uuid(), email text unique not null, password text not null, raw_user_meta_data jsonb not null default '{}',
  email_confirmed_at timestamptz default now(), totp_secret text, totp_ready boolean not null default false);
create function auth.uid() returns uuid language sql stable as
  $$ select (nullif(current_setting('request.jwt.claims', true), '')::json ->> 'sub')::uuid $$;
grant usage on schema auth, public to anon, authenticated;
grant execute on function auth.uid() to anon, authenticated;
alter default privileges in schema public grant execute on functions to anon, authenticated;
alter default privileges in schema public grant all on tables to anon, authenticated;`;

const id = (n: number) => `00000000-0000-4000-8000-00000000000${n}`;
export const USERS = { officer: id(1), waste: id(2), roads: id(3), kandy: id(4), citizen: id(5), manager: id(6), admin: id(7), roadsOfficer: id(8), neighbour: id(9) };
export const LOCAL_PASSWORD = "local-only";

// Practice accounts skip two-step sign-in, except Kandy's, so it can be tried and tested.
const account = (key: keyof typeof USERS, email: string, name: string) => `('${USERS[key]}', '${email}@example.test', '${LOCAL_PASSWORD}', '{"name": "${name}"}')`;
const PEOPLE = `
insert into auth.users (id, email, password, raw_user_meta_data) values
  ${account("officer", "officer", "Dilani Fernando")}, ${account("waste", "field.waste", "Kamal Silva")}, ${account("roads", "field.roads", "Faizal Rahim")},
  ${account("kandy", "kandy", "Tharindu Bandara")}, ${account("citizen", "citizen", "Nadeesha Perera")}, ${account("manager", "manager", "Anjali Wickrama")},
  ${account("admin", "admin", "Ishara Jayasuriya")}, ${account("roadsOfficer", "roads.officer", "Suresh Nathan")}, ${account("neighbour", "neighbour", "Ravi Kumar")};
insert into app.citizens values ('${USERS.citizen}', 'Nadeesha Perera', '0770000000');
insert into app.staff (user_id, council_id, name, role, department, two_step) values
  ('${USERS.officer}', 'cmb', 'Dilani Fernando', 'officer', null, false),
  ('${USERS.roadsOfficer}', 'cmb', 'Suresh Nathan', 'officer', 'roads', false),
  ('${USERS.waste}', 'cmb', 'Kamal Silva', 'field', 'waste', false),
  ('${USERS.roads}', 'cmb', 'Faizal Rahim', 'field', 'roads', false),
  ('${USERS.manager}', 'cmb', 'Anjali Wickrama', 'manager', null, false),
  ('${USERS.kandy}', 'kan', 'Tharindu Bandara', 'officer', null, true),
  ('${USERS.admin}', null, 'Ishara Jayasuriya', 'admin', null, false);`;

export type Caller = { userId?: string; ip?: string; aal?: "aal1" | "aal2" };
export class UnknownFunction extends Error {}

const MIGRATIONS = readdirSync(new URL("../supabase/migrations", import.meta.url)).sort();

/** Applies whatever this database has not had yet, so practice data survives updates. */
async function prepare(pg: PGlite, sample: boolean) {
  const started = (await pg.query<{ yes: boolean }>("select to_regclass('auth.applied') is not null as yes")).rows[0]!.yes;
  const done = started ? (await pg.query<{ file: string }>("select file from auth.applied")).rows.map((r) => r.file) : [];
  let todo = started ? "" : `${PLATFORM} create table auth.applied (file text primary key);`;
  for (const file of MIGRATIONS.filter((f) => !done.includes(f))) todo += `${sql(`migrations/${file}`)} insert into auth.applied values ('${file}');`;
  if (!started) todo += sql("places.sql") + PEOPLE + (sample ? readFileSync(new URL("./sample.sql", import.meta.url), "utf8") : "");
  // Kept apart, so a database made before these existed gets them too.
  if (sample && !done.includes("sample-more.sql")) todo += `${readFileSync(new URL("./sample-more.sql", import.meta.url), "utf8")} insert into auth.applied values ('sample-more.sql');`;
  if (sample && !done.includes("names.sql")) todo += `${readFileSync(new URL("./names.sql", import.meta.url), "utf8")} insert into auth.applied values ('names.sql');`;
  if (sample && !done.includes("dates.sql")) todo += `${readFileSync(new URL("./dates.sql", import.meta.url), "utf8")} insert into auth.applied values ('dates.sql');`;
  if (todo) await pg.exec(`begin;${todo};commit;`);
}

export async function createLocalDb(options: { dataDir?: string; sample?: boolean } = {}) {
  const pg = await PGlite.create(options.dataDir ? { dataDir: options.dataDir } : {});
  await prepare(pg, options.sample ?? false);

  /** Runs a public function the way Supabase's web interface would. */
  async function call<T = any>(name: string, args: Record<string, unknown> = {}, who: Caller = {}): Promise<T> {
    const found = await pg.query<{ names: string[] | null; types: string[] }>(
      `select proargnames names, array(select format_type(t, null) from unnest(proargtypes::oid[]) t) types
       from pg_proc where pronamespace = 'public'::regnamespace and proname = $1`, [name]);
    const fn = found.rows[0];
    const keys = Object.keys(args);
    if (!fn || keys.some((k) => !fn.names?.includes(k))) throw new UnknownFunction(name);
    const list = keys.map((k, i) => `"${k}" => $${i + 1}::${fn.types[fn.names!.indexOf(k)]}`).join(", ");
    return pg.transaction(async (tx) => {
      await tx.query("select set_config('request.jwt.claims', $1, true), set_config('request.headers', $2, true)",
        [who.userId ? JSON.stringify({ sub: who.userId, aal: who.aal ?? "aal2" }) : "", JSON.stringify(who.ip ? { "cf-connecting-ip": who.ip } : {})]);
      await tx.exec(`set local role ${who.userId ? "authenticated" : "anon"}`);
      return (await tx.query<{ r: T }>(`select public."${name}"(${list}) r`, Object.values(args))).rows[0]!.r;
    });
  }
  return { pg, call };
}
export type LocalDb = Awaited<ReturnType<typeof createLocalDb>>;
