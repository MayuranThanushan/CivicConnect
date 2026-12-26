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
export const USERS = { officer: id(1), fieldA: id(2), fieldB: id(3), other: id(4), stranger: id(5) };
export const LOCAL_PASSWORD = "local-only";

const PEOPLE = `
insert into auth.users values
  ('${USERS.officer}', 'officer@example.test', '${LOCAL_PASSWORD}'),
  ('${USERS.fieldA}', 'field.a@example.test', '${LOCAL_PASSWORD}'),
  ('${USERS.fieldB}', 'field.b@example.test', '${LOCAL_PASSWORD}'),
  ('${USERS.other}', 'other@example.test', '${LOCAL_PASSWORD}'),
  ('${USERS.stranger}', 'stranger@example.test', '${LOCAL_PASSWORD}');
insert into app.councils (id, name, ref_prefix, south, west, north, east) values ('other', 'Other council', 'OTH', 7.0, 80.0, 7.1, 80.1);
insert into app.categories (council_id, code, fix_days) values ('other', 'overflowing', 3);
insert into app.teams (council_id, id, name) values ('other', 1, 'Other team');
insert into app.staff (user_id, council_id, name, role, team_id) values
  ('${USERS.officer}', 'colombo', 'Local Officer', 'officer', null),
  ('${USERS.fieldA}', 'colombo', 'Local Field A', 'field', 1),
  ('${USERS.fieldB}', 'colombo', 'Local Field B', 'field', 2),
  ('${USERS.other}', 'other', 'Other Officer', 'officer', null);`;

export type Caller = { userId?: string; ip?: string };
export class UnknownFunction extends Error {}

export async function createLocalDb(dataDir?: string) {
  const pg = await PGlite.create(dataDir ? { dataDir } : {});
  const { rows } = await pg.query<{ ready: boolean }>("select to_regnamespace('app') is not null as ready");
  if (!rows[0]!.ready) await pg.exec(`begin;${PLATFORM}${sql("migrations/0001_core.sql")}${sql("pilot.sql")}${PEOPLE};commit;`);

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
        [who.userId ? JSON.stringify({ sub: who.userId }) : "", JSON.stringify(who.ip ? { "cf-connecting-ip": who.ip } : {})]);
      await tx.exec(`set local role ${who.userId ? "authenticated" : "anon"}`);
      return (await tx.query<{ r: T }>(`select public."${name}"(${list}) r`, Object.values(args))).rows[0]!.r;
    });
  }
  return { pg, call };
}
export type LocalDb = Awaited<ReturnType<typeof createLocalDb>>;
