// A free, local stand-in for Supabase's database. Development and tests only.
import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";

const sql = (path: string) => readFileSync(new URL(`../supabase/${path}`, import.meta.url), "utf8");

// The parts of Supabase our SQL relies on, including its habit of letting
// everyone run new functions, so tests catch a forgotten "revoke".
const PLATFORM = `
create role anon nologin; create role authenticated nologin;
create schema auth;
create table auth.users (id uuid primary key, email text unique not null, password text not null);
create function auth.uid() returns uuid language sql stable as
  $$ select (nullif(current_setting('request.jwt.claims', true), '')::json ->> 'sub')::uuid $$;
grant usage on schema auth, public to anon, authenticated;
grant execute on function auth.uid() to anon, authenticated;
alter default privileges in schema public grant execute on functions to anon, authenticated;
alter default privileges in schema public grant all on tables to anon, authenticated;`;

const id = (n: number) => `00000000-0000-4000-8000-00000000000${n}`;
export const USERS = { officer: id(1), fieldA: id(2), fieldB: id(3), other: id(4), stranger: id(5), manager: id(6) };
export const LOCAL_PASSWORD = "local-only";

const PEOPLE = `
alter table auth.users add column if not exists totp_secret text, add column if not exists totp_ready boolean not null default false;
-- Practice accounts for Colombo skip two-step sign-in. The other council keeps it, so it can be tried and tested.
update app.councils set two_step = false where id = 'colombo';
insert into auth.users (id, email, password) values
  ('${USERS.officer}', 'officer@example.test', '${LOCAL_PASSWORD}'),
  ('${USERS.fieldA}', 'field.a@example.test', '${LOCAL_PASSWORD}'),
  ('${USERS.fieldB}', 'field.b@example.test', '${LOCAL_PASSWORD}'),
  ('${USERS.other}', 'other@example.test', '${LOCAL_PASSWORD}'),
  ('${USERS.stranger}', 'stranger@example.test', '${LOCAL_PASSWORD}'),
  ('${USERS.manager}', 'manager@example.test', '${LOCAL_PASSWORD}') on conflict do nothing;
insert into app.councils (id, name, ref_prefix, south, west, north, east) values ('other', 'Other council', 'OTH', 7.0, 80.0, 7.1, 80.1) on conflict do nothing;
insert into app.categories (council_id, code, fix_days) values ('other', 'overflowing', 3) on conflict do nothing;
insert into app.teams (council_id, id, name) values ('other', 1, 'Other team') on conflict do nothing;
insert into app.staff (user_id, council_id, name, role, team_id) values
  ('${USERS.officer}', 'colombo', 'Local Officer', 'officer', null),
  ('${USERS.fieldA}', 'colombo', 'Local Field A', 'field', 1),
  ('${USERS.fieldB}', 'colombo', 'Local Field B', 'field', 2),
  ('${USERS.other}', 'other', 'Other Officer', 'officer', null),
  ('${USERS.manager}', 'colombo', 'Local Manager', 'manager', null) on conflict do nothing;`;

export type Caller = { userId?: string; ip?: string; aal?: "aal1" | "aal2" };
export class UnknownFunction extends Error {}

const MIGRATIONS = ["0001_core.sql", "0002_accountability.sql", "0003_pilot.sql"];

/** Applies whatever this database has not had yet, so practice data survives updates. */
async function prepare(pg: PGlite) {
  const one = async (q: string) => (await pg.query<{ yes: boolean }>(`select ${q} as yes`)).rows[0]!.yes;
  const started = await one("to_regnamespace('app') is not null");
  let todo = started ? "" : PLATFORM;
  if (!(await one("to_regclass('auth.applied') is not null"))) todo += "create table auth.applied (file text primary key);" + (started ? "insert into auth.applied values ('0001_core.sql');" : "");
  const done = todo ? (started ? ["0001_core.sql"] : []) : (await pg.query<{ file: string }>("select file from auth.applied")).rows.map((r) => r.file);
  for (const file of MIGRATIONS.filter((f) => !done.includes(f))) {
    todo += sql(`migrations/${file}`) + `insert into auth.applied values ('${file}');`;
    if (file === MIGRATIONS[0]) todo += sql("pilot.sql");
  }
  if (todo) await pg.exec(`begin;${todo}${PEOPLE};commit;`);
}

export async function createLocalDb(options: { dataDir?: string; pg?: PGlite; sample?: boolean } = {}) {
  const pg = options.pg ?? (await PGlite.create(options.dataDir ? { dataDir: options.dataDir } : {}));
  await prepare(pg);
  if (options.sample) await pg.exec(readFileSync(new URL("./sample.sql", import.meta.url), "utf8"));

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
