-- Tables live in "app", which the web cannot reach. The functions in "public" are the only way in,
-- and each one checks who is calling. Errors use a short code as the message.
create schema app;
revoke all on schema app from public;

create table app.settings (only_row boolean primary key default true check (only_row), salt text not null, keep_months integer not null default 12 check (keep_months between 1 and 120));
insert into app.settings (salt) values (gen_random_uuid()::text || gen_random_uuid()::text);
create table app.holidays (day date primary key);

create table app.districts (id text primary key, name text not null, name_si text not null, name_ta text not null, lat double precision not null, lng double precision not null);
-- A "desk" takes everything in its district that has no council of its own in this list yet.
create table app.councils (
  id text primary key, district text not null references app.districts, kind text not null check (kind in ('municipal', 'urban', 'pradeshiya', 'desk')),
  name text not null, name_si text, name_ta text, ref_prefix text not null unique check (ref_prefix ~ '^[A-Z]{3,4}$'), next_no integer not null default 1001,
  lat double precision not null, lng double precision not null, radius_km integer not null check (radius_km between 1 and 150));

create table app.departments (id text primary key, sort integer not null);
create table app.categories (
  code text primary key, department text not null references app.departments, sort integer not null,
  fix_days integer not null check (fix_days between 1 and 60), priority text not null check (priority in ('low', 'normal', 'high', 'urgent')), active boolean not null default true);

-- Citizens' own details, only for people who made an account and filled them in.
create table app.citizens (user_id uuid primary key, name text not null, phone text);
create table app.staff (
  user_id uuid primary key, council_id text references app.councils, name text not null, role text not null check (role in ('field', 'officer', 'manager', 'admin')),
  department text references app.departments, two_step boolean not null default true, active boolean not null default true,
  -- An administrator belongs to no council and sees all of them.
  check ((role = 'admin') = (council_id is null)), check (role <> 'field' or department is not null), check (role not in ('manager', 'admin') or department is null));

-- An issue is the real problem. A report is one person telling us about it.
create table app.issues (
  id uuid primary key default gen_random_uuid(), council_id text not null references app.councils, ref text not null unique,
  category text not null references app.categories, department text not null references app.departments, priority text not null check (priority in ('low', 'normal', 'high', 'urgent')),
  lat double precision not null, lng double precision not null, place text not null, description text not null,
  status text not null default 'submitted' check (status in ('submitted', 'assigned', 'in_progress', 'fix_submitted', 'closed', 'unconfirmed', 'reopened', 'rejected')),
  accepted boolean not null default false, assignee uuid references app.staff on update cascade, by_staff boolean not null default false,
  due_at timestamptz not null, late_step integer not null default 0 check (late_step between 0 and 2), created_at timestamptz not null default now(),
  fixed_at timestamptz, closed_at timestamptz, erased_at timestamptz, reopened_count integer not null default 0);
create index on app.issues (council_id, status, due_at);
create index on app.issues (status, due_at);
create table app.reports (
  id uuid primary key default gen_random_uuid(), issue_id uuid not null references app.issues, token_hash text not null unique, user_id uuid,
  ip_hash text, first boolean not null default true, said_fixed boolean not null default false, rating integer check (rating between 1 and 5), created_at timestamptz not null default now());
create index on app.reports (issue_id);
create index on app.reports (user_id);
create index on app.reports (created_at);
create unique index on app.reports (issue_id) where first;
create table app.photos (
  id uuid primary key default gen_random_uuid(), issue_id uuid not null references app.issues, kind text not null check (kind in ('before', 'after')),
  data bytea not null, created_at timestamptz not null default clock_timestamp());
create index on app.photos (issue_id);
create table app.messages (
  id bigint generated always as identity primary key, issue_id uuid not null references app.issues, author uuid references app.staff on update cascade,
  internal boolean not null default false, body text not null, at timestamptz not null default now());
create index on app.messages (issue_id);
create table app.events (
  id bigint generated always as identity primary key, issue_id uuid not null references app.issues, at timestamptz not null default now(),
  kind text not null, note text, actor uuid references app.staff on update cascade);
create index on app.events (issue_id);

do $$ declare t text; begin
  for t in select tablename from pg_tables where schemaname = 'app' loop execute format('alter table app.%I enable row level security', t); end loop;
end $$;

-- After a restore, sign-in accounts have new ids. Only that automatic step may touch the log, and only the link itself. Depth 1 is a direct edit.
create function app.keep_log() returns trigger language plpgsql set search_path = '' as $$ begin
  if tg_op = 'UPDATE' and pg_trigger_depth() > 1 and to_jsonb(new) - 'actor' = to_jsonb(old) - 'actor' and new.actor is not null then return new; end if;
  raise exception 'The activity log cannot be changed';
end $$;
create trigger keep_log before update or delete on app.events for each row execute function app.keep_log();
