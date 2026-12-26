-- The first local database set-up, kept so the upgrade test starts from the real thing.

create role anon nologin; create role authenticated nologin;
create schema auth;
create table auth.users (id uuid primary key, email text unique not null, password text not null);
create function auth.uid() returns uuid language sql stable as
  $$ select (nullif(current_setting('request.jwt.claims', true), '')::json ->> 'sub')::uuid $$;
grant usage on schema auth, public to anon, authenticated;
grant execute on function auth.uid() to anon, authenticated;
alter default privileges in schema public grant execute on functions to anon, authenticated;
alter default privileges in schema public grant all on tables to anon, authenticated;
--MIGRATION--

insert into auth.users values
  ('00000000-0000-4000-8000-000000000001', 'officer@example.test', 'local-only'),
  ('00000000-0000-4000-8000-000000000002', 'field.a@example.test', 'local-only'),
  ('00000000-0000-4000-8000-000000000003', 'field.b@example.test', 'local-only'),
  ('00000000-0000-4000-8000-000000000004', 'other@example.test', 'local-only'),
  ('00000000-0000-4000-8000-000000000005', 'stranger@example.test', 'local-only');
insert into app.councils (id, name, ref_prefix, south, west, north, east) values ('other', 'Other council', 'OTH', 7.0, 80.0, 7.1, 80.1);
insert into app.categories (council_id, code, fix_days) values ('other', 'overflowing', 3);
insert into app.teams (council_id, id, name) values ('other', 1, 'Other team');
insert into app.staff (user_id, council_id, name, role, team_id) values
  ('00000000-0000-4000-8000-000000000001', 'colombo', 'Local Officer', 'officer', null),
  ('00000000-0000-4000-8000-000000000002', 'colombo', 'Local Field A', 'field', 1),
  ('00000000-0000-4000-8000-000000000003', 'colombo', 'Local Field B', 'field', 2),
  ('00000000-0000-4000-8000-000000000004', 'other', 'Other Officer', 'officer', null);
