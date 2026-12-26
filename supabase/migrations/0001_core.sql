-- Tables live in "app", which the web cannot reach. The functions in "public" are the only way in,
-- and each one checks who is calling. Errors use a short code as the message.
create schema app;
revoke all on schema app from public;

create table app.settings (only_row boolean primary key default true check (only_row), salt text not null);
insert into app.settings (salt) values (gen_random_uuid()::text || gen_random_uuid()::text);

create table app.councils (
  id text primary key, name text not null, ref_prefix text not null unique, next_no integer not null default 1001,
  south double precision not null, west double precision not null, north double precision not null, east double precision not null);
create table app.holidays (council_id text references app.councils, day date, primary key (council_id, day));
create table app.categories (council_id text references app.councils, code text, fix_days integer not null check (fix_days between 1 and 60),
  active boolean not null default true, primary key (council_id, code));
create table app.teams (council_id text references app.councils, id integer, name text not null, primary key (council_id, id));
create table app.staff (
  user_id uuid primary key, council_id text not null references app.councils, name text not null,
  role text not null check (role in ('field', 'officer', 'manager')), team_id integer, active boolean not null default true,
  foreign key (council_id, team_id) references app.teams, check (role <> 'field' or team_id is not null));

-- An issue is the real problem. A report is one person telling us about it.
create table app.issues (
  id uuid primary key default gen_random_uuid(), council_id text not null references app.councils, ref text not null unique,
  category text not null, lat double precision not null, lng double precision not null, place text not null, description text not null,
  status text not null default 'submitted' check (status in ('submitted', 'assigned', 'in_progress', 'fix_submitted', 'closed', 'reopened', 'rejected')),
  team_id integer, due_at timestamptz not null, created_at timestamptz not null default now(), fixed_at timestamptz, closed_at timestamptz,
  reopened_count integer not null default 0, unique (council_id, id),
  foreign key (council_id, category) references app.categories, foreign key (council_id, team_id) references app.teams);
create index on app.issues (council_id, status, due_at);
create table app.reports (
  id uuid primary key default gen_random_uuid(), council_id text not null, issue_id uuid not null, token_hash text not null unique,
  ip_hash text, created_at timestamptz not null default now(), foreign key (council_id, issue_id) references app.issues (council_id, id));
create index on app.reports (council_id, created_at);
create index on app.reports (issue_id);
create table app.photos (
  id uuid primary key default gen_random_uuid(), council_id text not null, issue_id uuid not null, kind text not null check (kind in ('before', 'after')),
  data bytea not null, created_at timestamptz not null default clock_timestamp(), foreign key (council_id, issue_id) references app.issues (council_id, id));
create index on app.photos (issue_id);
create table app.events (
  id bigint generated always as identity primary key, council_id text not null, issue_id uuid not null, at timestamptz not null default now(),
  kind text not null, note text, actor uuid references app.staff, foreign key (council_id, issue_id) references app.issues (council_id, id));
create index on app.events (issue_id);

do $$ declare t text; begin
  for t in select tablename from pg_tables where schemaname = 'app' loop execute format('alter table app.%I enable row level security', t); end loop;
end $$;

create function app.fail(p_code text) returns void language plpgsql set search_path = '' as
  $$ begin raise exception using message = p_code, errcode = 'P0001'; end $$;

create function app.keep_log() returns trigger language plpgsql set search_path = '' as
  $$ begin raise exception 'The activity log cannot be changed'; end $$;
create trigger keep_log before update or delete on app.events for each row execute function app.keep_log();

create function app.hash(p_text text) returns text language sql immutable set search_path = '' as
  $$ select encode(sha256(convert_to(p_text, 'UTF8')), 'hex') $$;

-- Due at the end of the last working day. Work days are Monday to Friday, minus the council's holidays.
create function app.add_working_days(p_council text, p_from timestamptz, p_days integer) returns timestamptz
language plpgsql stable set search_path = '' as $$
declare d date := (p_from at time zone 'Asia/Colombo')::date; n integer := 0;
begin
  while n < p_days loop
    d := d + 1;
    if extract(isodow from d) < 6 and not exists (select 1 from app.holidays h where h.council_id = p_council and h.day = d) then n := n + 1; end if;
  end loop;
  return ((d + 1)::timestamp at time zone 'Asia/Colombo') - interval '1 second';
end $$;

create function app.add_photo(p_council text, p_issue uuid, p_kind text, p_photo text) returns void language plpgsql set search_path = '' as $$
declare b bytea;
begin
  if p_photo is null or length(p_photo) > 540000 then perform app.fail('bad_photo'); end if;
  begin b := decode(p_photo, 'base64'); exception when others then perform app.fail('bad_photo'); end;
  if octet_length(b) not between 100 and 400000 or substring(b from 1 for 3) <> '\xffd8ff'::bytea then perform app.fail('bad_photo'); end if;
  insert into app.photos (council_id, issue_id, kind, data) values (p_council, p_issue, p_kind, b);
end $$;

create function app.log(p_issue app.issues, p_kind text, p_note text default null, p_actor uuid default null) returns void
language sql set search_path = '' as
  $$ insert into app.events (council_id, issue_id, kind, note, actor) values (p_issue.council_id, p_issue.id, p_kind, p_note, p_actor) $$;

-- The signed-in staff member, or an error.
create function app.me() returns app.staff language plpgsql stable set search_path = '' as $$
declare s app.staff;
begin
  select * into s from app.staff where user_id = auth.uid() and active;
  if not found then perform app.fail('not_allowed'); end if;
  return s;
end $$;

-- One issue the staff member may see, locked so that two people cannot change it at once.
create function app.staff_issue(p_me app.staff, p_id uuid) returns app.issues language plpgsql set search_path = '' as $$
declare i app.issues;
begin
  select * into i from app.issues where id = p_id and council_id = p_me.council_id
    and (p_me.role <> 'field' or team_id = p_me.team_id) for update;
  if not found then perform app.fail('not_found'); end if;
  return i;
end $$;

create function app.token_issue(p_token text) returns app.issues language plpgsql set search_path = '' as $$
declare i app.issues;
begin
  select x.* into i from app.issues x join app.reports r on r.issue_id = x.id where r.token_hash = app.hash(p_token) for update of x;
  if not found then perform app.fail('not_found'); end if;
  return i;
end $$;

------------------------------------------------------------ Residents

create function public.get_council(p_council text) returns json language plpgsql stable security definer set search_path = '' as $$
declare r json;
begin
  select json_build_object('id', c.id, 'name', c.name, 'south', c.south, 'west', c.west, 'north', c.north, 'east', c.east,
    'categories', (select json_agg(code order by code) from app.categories where council_id = c.id and active)) into r
  from app.councils c where c.id = p_council;
  if r is null then perform app.fail('not_found'); end if;
  return r;
end $$;

create function public.create_report(p_council text, p_token text, p_category text, p_lat double precision, p_lng double precision,
  p_place text, p_description text, p_photo text) returns json language plpgsql security definer set search_path = '' as $$
declare c app.councils; cat app.categories; i app.issues; v_hash text; v_ip text; v_ip_hash text; h json; n integer;
begin
  if p_token is null or p_token !~ '^[A-Za-z0-9_-]{43}$' then perform app.fail('bad_input'); end if;
  v_hash := app.hash(p_token);
  -- The phone chooses the token, so a retry after a lost connection finds the first report.
  perform pg_advisory_xact_lock(hashtextextended(v_hash, 0));
  select x.* into i from app.issues x join app.reports r on r.issue_id = x.id where r.token_hash = v_hash;
  if found then return json_build_object('ref', i.ref); end if;

  select * into c from app.councils where id = p_council;
  if not found then perform app.fail('bad_input'); end if;
  select * into cat from app.categories where council_id = c.id and code = p_category and active;
  if not found or p_lat is null or p_lng is null or length(trim(coalesce(p_place, ''))) not between 1 and 120
    or length(coalesce(p_description, '')) > 500 then perform app.fail('bad_input'); end if;
  if not (p_lat between c.south and c.north and p_lng between c.west and c.east) then perform app.fail('outside_area'); end if;

  h := nullif(current_setting('request.headers', true), '')::json;
  v_ip := coalesce(h ->> 'cf-connecting-ip', split_part(h ->> 'x-forwarded-for', ',', 1));
  if v_ip <> '' then
    select app.hash(salt || v_ip) into v_ip_hash from app.settings;
    perform pg_advisory_xact_lock(hashtextextended(v_ip_hash, 1));
    select count(*) into n from app.reports where ip_hash = v_ip_hash and created_at > now() - interval '1 hour';
    if n >= 10 then perform app.fail('too_many'); end if;
  end if;
  select count(*) into n from app.reports where council_id = c.id and created_at > now() - interval '1 day';
  if n >= 300 then perform app.fail('too_many'); end if;

  update app.councils set next_no = next_no + 1 where id = c.id returning next_no - 1 into n;
  insert into app.issues (council_id, ref, category, lat, lng, place, description, due_at)
  values (c.id, c.ref_prefix || '-' || n, p_category, p_lat, p_lng, trim(p_place), trim(coalesce(p_description, '')),
    app.add_working_days(c.id, now(), cat.fix_days)) returning * into i;
  insert into app.reports (council_id, issue_id, token_hash, ip_hash) values (c.id, i.id, v_hash, v_ip_hash);
  perform app.add_photo(c.id, i.id, 'before', p_photo);
  perform app.log(i, 'submitted');
  return json_build_object('ref', i.ref);
end $$;

create function public.track_report(p_token text) returns json language plpgsql security definer set search_path = '' as $$
declare i app.issues := app.token_issue(p_token);
begin
  return json_build_object('ref', i.ref, 'category', i.category, 'place', i.place, 'description', i.description, 'status', i.status,
    'due_at', i.due_at, 'created_at', i.created_at,
    'events', (select json_agg(json_build_object('kind', kind, 'note', note, 'at', at) order by id) from app.events where issue_id = i.id),
    'photos', (select json_agg(json_build_object('id', id, 'kind', kind) order by created_at) from app.photos where issue_id = i.id));
end $$;

create function public.report_photo(p_token text, p_photo uuid) returns text language plpgsql security definer set search_path = '' as $$
declare i app.issues := app.token_issue(p_token); r text;
begin
  select translate(encode(data, 'base64'), E'\n', '') into r from app.photos where id = p_photo and issue_id = i.id;
  if r is null then perform app.fail('not_found'); end if;
  return r;
end $$;

create function public.answer_fix(p_token text, p_fixed boolean) returns void language plpgsql security definer set search_path = '' as $$
declare i app.issues := app.token_issue(p_token);
begin
  if p_fixed is null then perform app.fail('bad_input'); end if;
  if i.status <> 'fix_submitted' then perform app.fail('changed'); end if;
  if p_fixed then update app.issues set status = 'closed', closed_at = now() where id = i.id;
  else update app.issues set status = 'reopened', fixed_at = null, reopened_count = reopened_count + 1 where id = i.id; end if;
  perform app.log(i, case when p_fixed then 'confirmed' else 'reopened' end);
end $$;

------------------------------------------------------------ Staff

create function public.my_profile() returns json language plpgsql stable security definer set search_path = '' as $$
declare me app.staff := app.me();
begin
  return (select json_build_object('name', me.name, 'role', me.role, 'council', c.name,
    'teams', (select json_agg(json_build_object('id', t.id, 'name', t.name) order by t.id) from app.teams t where t.council_id = c.id))
    from app.councils c where c.id = me.council_id);
end $$;

create function public.list_issues(p_view text) returns json language plpgsql stable security definer set search_path = '' as $$
declare me app.staff := app.me(); s text[];
begin
  s := case p_view when 'open' then array['submitted', 'assigned', 'in_progress', 'reopened'] when 'waiting' then array['fix_submitted']
    when 'closed' then array['closed', 'rejected'] end;
  if s is null then perform app.fail('bad_input'); end if;
  return (select coalesce(json_agg(x), '[]') from (
    select i.id, i.ref, i.category, i.place, i.status, i.lat, i.lng, i.due_at, i.created_at, t.name as team,
      i.status <> all (array['fix_submitted', 'closed', 'rejected']) and i.due_at < now() as overdue
    from app.issues i left join app.teams t on t.council_id = i.council_id and t.id = i.team_id
    where i.council_id = me.council_id and i.status = any (s) and (me.role <> 'field' or i.team_id = me.team_id)
    order by case when p_view = 'closed' then null else i.due_at end, i.created_at desc limit 200) x);
end $$;

create function public.get_issue(p_id uuid) returns json language plpgsql security definer set search_path = '' as $$
declare me app.staff := app.me(); i app.issues := app.staff_issue(me, p_id);
begin
  return json_build_object('id', i.id, 'ref', i.ref, 'category', i.category, 'place', i.place, 'description', i.description, 'status', i.status,
    'lat', i.lat, 'lng', i.lng, 'team_id', i.team_id, 'due_at', i.due_at, 'created_at', i.created_at, 'reopened_count', i.reopened_count,
    'team', (select name from app.teams where council_id = i.council_id and id = i.team_id),
    'overdue', i.status not in ('fix_submitted', 'closed', 'rejected') and i.due_at < now(),
    'events', (select json_agg(json_build_object('kind', e.kind, 'note', e.note, 'at', e.at, 'actor', s.name) order by e.id)
      from app.events e left join app.staff s on s.user_id = e.actor where e.issue_id = i.id),
    'photos', (select json_agg(json_build_object('id', id, 'kind', kind) order by created_at) from app.photos where issue_id = i.id));
end $$;

create function public.staff_photo(p_photo uuid) returns text language plpgsql stable security definer set search_path = '' as $$
declare me app.staff := app.me(); r text;
begin
  select translate(encode(p.data, 'base64'), E'\n', '') into r from app.photos p join app.issues i on i.id = p.issue_id
  where p.id = p_photo and i.council_id = me.council_id and (me.role <> 'field' or i.team_id = me.team_id);
  if r is null then perform app.fail('not_found'); end if;
  return r;
end $$;

create function public.assign_issue(p_id uuid, p_team integer) returns void language plpgsql security definer set search_path = '' as $$
declare me app.staff := app.me(); i app.issues := app.staff_issue(me, p_id); v_team text;
begin
  if me.role = 'field' then perform app.fail('not_allowed'); end if;
  select name into v_team from app.teams where council_id = me.council_id and id = p_team;
  if v_team is null then perform app.fail('bad_input'); end if;
  if i.status not in ('submitted', 'reopened', 'assigned') then perform app.fail('changed'); end if;
  update app.issues set status = 'assigned', team_id = p_team where id = i.id;
  perform app.log(i, 'assigned', v_team, me.user_id);
end $$;

create function public.start_issue(p_id uuid) returns void language plpgsql security definer set search_path = '' as $$
declare me app.staff := app.me(); i app.issues := app.staff_issue(me, p_id);
begin
  if i.status <> 'assigned' then perform app.fail('changed'); end if;
  update app.issues set status = 'in_progress' where id = i.id;
  perform app.log(i, 'started', null, me.user_id);
end $$;

create function public.block_issue(p_id uuid, p_reason text) returns void language plpgsql security definer set search_path = '' as $$
declare me app.staff := app.me(); i app.issues := app.staff_issue(me, p_id);
begin
  if coalesce(p_reason, '') not in ('disposal_closed', 'vehicle', 'access') then perform app.fail('bad_input'); end if;
  if i.status not in ('assigned', 'in_progress') then perform app.fail('changed'); end if;
  perform app.log(i, 'blocked', p_reason, me.user_id);
end $$;

create function public.submit_fix(p_id uuid, p_photo text, p_reason text) returns void language plpgsql security definer set search_path = '' as $$
declare me app.staff := app.me(); i app.issues := app.staff_issue(me, p_id);
begin
  if p_photo is null and coalesce(p_reason, '') not in ('unsafe', 'dark', 'no_camera') then perform app.fail('bad_input'); end if;
  if i.status <> 'in_progress' then perform app.fail('changed'); end if;
  if p_photo is not null then perform app.add_photo(i.council_id, i.id, 'after', p_photo); end if;
  update app.issues set status = 'fix_submitted', fixed_at = now() where id = i.id;
  perform app.log(i, 'fix_submitted', case when p_photo is null then p_reason end, me.user_id);
end $$;

create function public.reject_issue(p_id uuid, p_reason text) returns void language plpgsql security definer set search_path = '' as $$
declare me app.staff := app.me(); i app.issues := app.staff_issue(me, p_id);
begin
  if me.role = 'field' then perform app.fail('not_allowed'); end if;
  if coalesce(p_reason, '') not in ('not_found', 'not_council', 'unsuitable') then perform app.fail('bad_input'); end if;
  if i.status <> 'submitted' then perform app.fail('changed'); end if;
  update app.issues set status = 'rejected', closed_at = now() where id = i.id;
  perform app.log(i, 'rejected', p_reason, me.user_id);
end $$;

------------------------------------------------------------ Who may run what

revoke execute on all functions in schema app from public;
do $$ declare f record; begin
  for f in select oid::regprocedure sig, proname from pg_proc where pronamespace = 'public'::regnamespace
    and proname = any (array['get_council', 'create_report', 'track_report', 'report_photo', 'answer_fix', 'my_profile', 'list_issues', 'get_issue',
      'staff_photo', 'assign_issue', 'start_issue', 'block_issue', 'submit_fix', 'reject_issue']) loop
    execute format('revoke execute on function %s from public, anon, authenticated', f.sig);
    execute format('grant execute on function %s to authenticated', f.sig);
    if f.proname = any (array['get_council', 'create_report', 'track_report', 'report_photo', 'answer_fix']) then
      execute format('grant execute on function %s to anon', f.sig);
    end if;
  end loop;
end $$;
