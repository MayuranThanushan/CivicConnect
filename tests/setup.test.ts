import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import { expect, test } from "vitest";

// The one file pasted into Supabase must work on an empty database, and so must the commands in the guide.
test("the setup file and the guide's own commands run on an empty database", async () => {
  execFileSync(process.execPath, ["--experimental-strip-types", "--no-warnings", "tools/setup-sql.ts"]);
  const db = new PGlite();
  // Supabase provides these.
  await db.exec(`create role anon; create role authenticated; create role service_role; create schema auth; create schema cron;
    create table auth.users (id uuid primary key, email text, raw_user_meta_data jsonb);
    create function auth.uid() returns uuid language sql as 'select null::uuid'; create function auth.jwt() returns jsonb language sql as $$ select '{}'::jsonb $$;
    create function cron.schedule(text, text, text) returns bigint language sql as 'select 1::bigint';`);
  await db.exec(readFileSync("private/setup.sql", "utf8").replace("create extension if not exists pg_cron;", ""));
  expect((await db.query<{ n: number }>("select count(*)::int n from app.councils")).rows[0]!.n).toBe(54);
  const guide = readFileSync("docs/DEPLOY.md", "utf8");
  const id = "00000000-0000-4000-8000-000000000001";
  await db.exec(`insert into app.staff (user_id, council_id, name, role) ${/values \('PASTE-USER-ID'.*;/.exec(guide)![0].replace("PASTE-USER-ID", id)}`);
  await db.exec(`insert into app.issues (council_id, ref, category, department, priority, lat, lng, place, description, due_at)
    select 'cmb', 'CMB-1234', code, department, 'normal', 6.93456, 79.84321, 'Secret place', 'Secret words', now() from app.categories limit 1`);
  await db.exec(/do \$\$[\s\S]*?end \$\$;/.exec(guide)![0]);
  expect((await db.query("select place, description, lat from app.issues")).rows).toEqual([{ place: "", description: "", lat: 6.93 }]);
  await db.exec(/truncate app\..*;/.exec(guide)![0]);
  await db.exec(/select ip_hash is not null.*?;/.exec(guide)![0]);
  await db.close();
}, 60_000);
