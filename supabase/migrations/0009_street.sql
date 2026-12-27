-- Follow a street, collection days, one job for many reports, trouble spots, a monthly card, storm mode and voice notes.

------------------------------------------------------------ Tables

-- A place someone wants news about. Kept to about 100 metres: it may be their home.
create table app.follows (
  id uuid primary key default gen_random_uuid(), user_id uuid not null, name text not null, council_id text not null references app.councils, lat double precision not null, lng double precision not null,
  radius integer not null check (radius in (500, 1000, 2000)), area text, created_at timestamptz not null default now());
create index on app.follows (user_id);
create index on app.follows (lat);
-- When a truck comes. "days" are weekdays, 0 is Sunday. Areas have the names the council uses.
create table app.rounds (
  id uuid primary key default gen_random_uuid(), council_id text not null references app.councils, area text not null, kind text not null check (kind in ('mixed', 'food', 'recycling', 'garden')),
  days integer[] not null check (cardinality(days) between 1 and 7 and days <@ array[0, 1, 2, 3, 4, 5, 6]), starts time);
create unique index on app.rounds (council_id, lower(area), kind);
-- No council means the whole country.
create table app.storms (id uuid primary key default gen_random_uuid(), council_id text references app.councils, until timestamptz not null, started_at timestamptz not null default now());
-- One short recording for a report, for people who would rather speak than type. Only for the person and the staff on the job.
create table app.voices (issue_id uuid primary key references app.issues, data bytea not null, type text not null check (type in ('audio/webm', 'audio/mp4', 'audio/ogg')), created_at timestamptz not null default now());
alter table app.follows enable row level security;
alter table app.rounds enable row level security;
alter table app.storms enable row level security;
alter table app.voices enable row level security;
-- The job a report was joined to.
alter table app.issues add merged_into uuid references app.issues;
create index on app.issues (merged_into) where merged_into is not null;
create index on app.issues (council_id, category, lat);

------------------------------------------------------------ A street

-- Always from the rounded spot. With the exact one, asking again and again from different sides would give a private place away.
create function app.near(p_lat double precision, p_lng double precision, i app.issues) returns double precision language sql immutable set search_path = '' as
  $$ select app.metres(round(i.lat::numeric, 3)::float8, round(i.lng::numeric, 3)::float8, round(p_lat::numeric, 3)::float8, round(p_lng::numeric, 3)::float8) $$;
create function app.in_area(f app.follows, i app.issues) returns boolean language sql immutable set search_path = '' as
  $$ select i.lat between f.lat - 0.02 and f.lat + 0.02 and app.near(f.lat, f.lng, i) <= f.radius $$;
create function app.storm(p_council text) returns timestamptz language sql stable set search_path = '' as
  $$ select max(until) from app.storms where until > now() and (council_id is null or council_id = p_council) $$;

create function public.get_rounds(p_council text) returns json language sql stable security definer set search_path = '' as $$
  select coalesce(json_agg(json_build_object('id', id, 'area', area, 'kind', kind, 'days', days, 'starts', to_char(starts, 'HH24:MI')) order by lower(area), kind), '[]') from app.rounds where council_id = p_council $$;

create function public.street_view(p_council text, p_lat double precision, p_lng double precision, p_radius integer) returns json language plpgsql stable security definer set search_path = '' as $$
begin
  if p_lat is null or p_lng is null or coalesce(p_radius, 0) not in (500, 1000, 2000) or not exists (select 1 from app.councils where id = p_council) then perform app.fail('bad_input'); end if;
  return (with around as (select i.*, app.near(p_lat, p_lng, i) as far from app.issues i
      where i.lat between p_lat - 0.02 and p_lat + 0.02 and i.accepted and i.erased_at is null and i.status <> 'rejected' and app.near(p_lat, p_lng, i) <= p_radius and (app.active(i.status) or i.status = 'fix_submitted' or i.fixed_at > now() - interval '90 days'))
    select json_build_object('open', count(*) filter (where app.active(status)), 'fixed', count(*) filter (where not app.active(status)),
      'rows', (select coalesce(json_agg(x), '[]') from (select ref, category, status, due_at, coalesce(fixed_at, created_at) as at, round(far / 100) * 100 as metres, round(lat::numeric, 3)::float8 as lat, round(lng::numeric, 3)::float8 as lng
        from around order by app.active(status) desc, coalesce(fixed_at, created_at) desc limit 40) x),
      'rounds', public.get_rounds(p_council), 'storm', app.storm(p_council),
      'notices', (select coalesce(json_agg(x), '[]') from (select id, council_id as council, kind, title, body, ends_on, created_at from app.notices
        where ends_on >= (now() at time zone 'Asia/Colombo')::date and (council_id is null or council_id = p_council) order by kind = 'warning' desc, created_at desc limit 5) x)) from around);
end $$;

create function public.my_follows() returns json language plpgsql stable security definer set search_path = '' as $$
declare v_user uuid := app.user_id();
begin
  return (select coalesce(json_agg(json_build_object('id', id, 'name', name, 'council', council_id, 'lat', lat, 'lng', lng, 'radius', radius, 'area', area) order by created_at), '[]') from app.follows where user_id = v_user);
end $$;
create function public.save_follow(p_name text, p_council text, p_lat double precision, p_lng double precision, p_radius integer, p_area text default null, p_id uuid default null) returns uuid language plpgsql security definer set search_path = '' as $$
declare v_user uuid := app.user_id(); v_id uuid; v_area text := nullif(trim(coalesce(p_area, '')), '');
begin
  perform app.polite(p_name);
  if length(trim(coalesce(p_name, ''))) not between 1 and 80 or app.has_link(p_name) or p_lat is null or p_lng is null or coalesce(p_radius, 0) not in (500, 1000, 2000)
    or not (p_lat between 5.85 and 9.9 and p_lng between 79.4 and 82) or not exists (select 1 from app.councils where id = p_council)
    or (v_area is not null and not exists (select 1 from app.rounds where council_id = p_council and lower(area) = lower(v_area))) then perform app.fail('bad_input'); end if;
  if p_id is not null then
    update app.follows set name = trim(p_name), council_id = p_council, lat = round(p_lat::numeric, 3), lng = round(p_lng::numeric, 3), radius = p_radius, area = v_area where id = p_id and user_id = v_user returning id into v_id;
    if v_id is null then perform app.fail('not_found'); end if;
    return v_id;
  end if;
  perform pg_advisory_xact_lock(hashtextextended(v_user::text, 4));
  if (select count(*) from app.follows where user_id = v_user) >= 3 then perform app.fail('three_places'); end if;
  insert into app.follows (user_id, name, council_id, lat, lng, radius, area) values (v_user, trim(p_name), p_council, round(p_lat::numeric, 3), round(p_lng::numeric, 3), p_radius, v_area) returning id into v_id;
  return v_id;
end $$;
create function public.drop_follow(p_id uuid) returns void language plpgsql security definer set search_path = '' as $$
declare v_user uuid := app.user_id();
begin delete from app.follows where id = p_id and user_id = v_user; end $$;

-- News beyond the app about a followed street: one of each kind a day at most, however much happens.
create function app.tell_of_area() returns trigger language plpgsql security definer set search_path = '' as $$
declare i app.issues; r record; v_kind text := case when new.kind = 'assigned' then 'area_new' else 'area_fixed' end;
begin
  if new.kind not in ('assigned', 'confirmed', 'auto_confirmed') or new.at < now() - interval '1 hour' or (new.kind = 'assigned' and exists (select 1 from app.events where issue_id = new.issue_id and kind = 'assigned' and id < new.id)) then return null; end if;
  select * into i from app.issues where id = new.issue_id;
  for r in select distinct f.user_id from app.follows f where app.in_area(f, i) and f.user_id is distinct from new.actor and not exists (select 1 from app.reports p where p.issue_id = i.id and p.user_id = f.user_id)
    and not exists (select 1 from app.outbox o where o.user_id = f.user_id and o.kind = v_kind and o.created_at > now() - interval '20 hours') loop
    perform app.tell(r.user_id, v_kind, '');
  end loop;
  return null;
end $$;
create trigger tell_area after insert on app.events for each row execute function app.tell_of_area();

------------------------------------------------------------ Collection days

create function public.save_round(p_council text, p_area text, p_kind text, p_days integer[], p_starts text default null) returns void language plpgsql security definer set search_path = '' as $$
declare me app.staff := app.boss(); v_days integer[];
begin
  if me.council_id is not null and p_council is distinct from me.council_id then perform app.fail('not_allowed'); end if;
  perform app.polite(p_area);
  select array_agg(distinct d order by d) into v_days from unnest(p_days) d;
  if app.letters(p_area) < 2 or length(trim(p_area)) > 60 or app.has_link(p_area) or coalesce(p_kind, '') not in ('mixed', 'food', 'recycling', 'garden') or v_days is null or not v_days <@ array[0, 1, 2, 3, 4, 5, 6] or array_position(v_days, null) is not null
    or (p_starts <> '' and p_starts !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$') or not exists (select 1 from app.councils where id = p_council) then perform app.fail('bad_input'); end if;
  -- The same area and kind again is a correction.
  insert into app.rounds (council_id, area, kind, days, starts) values (p_council, trim(p_area), p_kind, v_days, nullif(p_starts, '')::time)
    on conflict (council_id, lower(area), kind) do update set area = excluded.area, days = excluded.days, starts = excluded.starts;
end $$;
create function public.drop_round(p_id uuid) returns void language plpgsql security definer set search_path = '' as $$
declare me app.staff := app.boss();
begin delete from app.rounds where id = p_id and (me.council_id is null or council_id = me.council_id); end $$;
-- Runs every evening: tells those who follow an area where a truck comes tomorrow.
create function app.remind() returns void language plpgsql set search_path = '' as $$
declare r record; v_day integer := extract(dow from (now() at time zone 'Asia/Colombo')::date + 1);
begin
  for r in select distinct f.user_id from app.follows f join app.rounds o on o.council_id = f.council_id and lower(o.area) = lower(f.area) where v_day = any (o.days)
    and not exists (select 1 from app.outbox x where x.user_id = f.user_id and x.kind = 'collection' and x.created_at > now() - interval '20 hours') loop
    perform app.tell(r.user_id, 'collection', '');
  end loop;
end $$;

------------------------------------------------------------ Storm mode

create function public.storm_now() returns json language sql stable security definer set search_path = '' as $$
  select coalesce(json_agg(json_build_object('council', council_id, 'until', until) order by council_id nulls first), '[]') from app.storms where until > now() $$;
-- Hours from now. None ends it at once.
create function public.set_storm(p_council text, p_hours integer) returns void language plpgsql security definer set search_path = '' as $$
declare me app.staff := app.boss();
begin
  if me.council_id is not null and p_council is distinct from me.council_id then perform app.fail('not_allowed'); end if;
  if coalesce(p_hours, -1) not between 0 and 72 or (p_council is not null and not exists (select 1 from app.councils where id = p_council)) then perform app.fail('bad_input'); end if;
  delete from app.storms where council_id is not distinct from p_council;
  if p_hours > 0 then insert into app.storms (council_id, until) values (p_council, now() + make_interval(hours => p_hours)); end if;
end $$;
-- Water, fallen trees and open manholes go one step up while it lasts, and so does their deadline.
create function app.hurry() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.category in ('road_flooded', 'drain_blocked', 'tree_danger', 'manhole') and new.status = 'submitted' and new.created_at > now() - interval '1 hour' and new.priority <> 'urgent' and app.storm(new.council_id) is not null then
    new.priority := case new.priority when 'low' then 'normal' when 'normal' then 'high' else 'urgent' end;
    new.due_at := app.due(new.category, new.priority, new.created_at);
  end if;
  return new;
end $$;
create trigger hurry before insert on app.issues for each row execute function app.hurry();

------------------------------------------------------------ One job for many reports

create function app.main_ref(p_ref text) returns text language sql stable set search_path = '' as
  $$ select coalesce((select m.ref from app.issues i join app.issues m on m.id = i.merged_into where i.ref = p_ref), p_ref) $$;
create or replace function app.my_report(p_token text) returns app.reports language plpgsql set search_path = '' as $$
declare r app.reports;
begin
  if p_token ~ '^[A-Z]{3,4}-[0-9]+$' then
    select x.* into r from app.reports x join app.issues i on i.id = x.issue_id where i.ref = app.main_ref(p_token) and x.user_id = auth.uid() order by x.first desc, x.created_at limit 1;
  else select * into r from app.reports where token_hash = app.hash(p_token); end if;
  if r.id is null then perform app.fail('not_found'); end if;
  perform 1 from app.issues where id = r.issue_id for update;
  -- Read again now that nobody else can change it.
  select * into r from app.reports where id = r.id;
  return r;
end $$;
create or replace function public.check_ref(p_ref text) returns json language plpgsql stable security definer set search_path = '' as $$
declare r json;
begin
  select json_build_object('ref', ref, 'category', category, 'council', council_id, 'department', department, 'status', status, 'priority', priority, 'created_at', created_at, 'due_at', due_at, 'people', app.people(id),
    'updated_at', (select max(at) from app.events where issue_id = i.id),
    'events', (select json_agg(json_build_object('kind', kind, 'note', note, 'at', at) order by id) from app.events where issue_id = i.id and kind not in ('photo_added', 'photo_removed', 'joined')))
    into r from app.issues i where ref = app.main_ref(upper(trim(p_ref)));
  if r is null then perform app.fail('not_found'); end if;
  return r;
end $$;

-- What an officer should know before sending a team: the same problem reported beside it, how often it came back, what was joined to it, and whether there is a voice note.
create function public.issue_context(p_id uuid) returns json language plpgsql stable security definer set search_path = '' as $$
declare me app.staff := app.me(); i app.issues;
begin
  select * into i from app.issues x where x.id = p_id and app.sees(me, x);
  if not found then perform app.fail('not_found'); end if;
  return json_build_object(
    'similar', case when me.role = 'field' or not app.active(i.status) then '[]' else (select coalesce(json_agg(x), '[]') from (select o.id, o.ref, o.place, o.status, o.created_at, app.people(o.id) as people, round(app.metres(o.lat, o.lng, i.lat, i.lng)) as metres from app.issues o
      where o.council_id = i.council_id and o.category = i.category and o.id <> i.id and app.active(o.status) and app.sees(me, o) and o.lat between i.lat - 0.003 and i.lat + 0.003 and app.metres(o.lat, o.lng, i.lat, i.lng) <= 300 order by metres limit 10) x) end,
    'times', (select count(*) from app.issues o where o.council_id = i.council_id and o.category = i.category and o.status <> 'rejected' and o.created_at > now() - interval '12 months' and o.lat between i.lat - 0.002 and i.lat + 0.002 and app.metres(o.lat, o.lng, i.lat, i.lng) <= 150),
    'joined', (select coalesce(json_agg(json_build_object('id', id, 'ref', ref) order by ref), '[]') from app.issues where merged_into = i.id), 'into', (select json_build_object('id', id, 'ref', ref) from app.issues where id = i.merged_into),
    'voice', exists (select 1 from app.voices where issue_id = i.id));
end $$;

-- Everyone who reported the others now follows this one. Their words go along as a note for staff; photos nobody has checked stay where they were.
create function public.group_issues(p_into uuid, p_ids uuid[]) returns integer language plpgsql security definer set search_path = '' as $$
declare me app.staff := app.lead(); main app.issues; o app.issues; v_id uuid; r record; n integer := 0;
begin
  if p_ids is null or cardinality(p_ids) not between 1 and 20 or p_into = any (p_ids) then perform app.fail('bad_input'); end if;
  -- Always locked in the same order, so two officers doing this at once cannot block each other.
  perform 1 from app.issues x where x.id = p_into or x.id = any (p_ids) order by x.id for update;
  main := app.staff_issue(me, p_into);
  if not app.active(main.status) then perform app.fail('changed'); end if;
  for v_id in select distinct x from unnest(p_ids) x loop
    o := app.staff_issue(me, v_id);
    if not app.active(o.status) then perform app.fail('changed'); end if;
    if o.council_id <> main.council_id or o.category <> main.category or app.metres(o.lat, o.lng, main.lat, main.lng) > 1000 then perform app.fail('bad_input'); end if;
    for r in select distinct user_id from app.reports where issue_id = o.id and user_id is not null loop perform app.tell(r.user_id, 'grouped', main.ref); end loop;
    update app.reports set issue_id = main.id, first = false where issue_id = o.id;
    insert into app.messages (issue_id, author, internal, body) values (main.id, me.user_id, true, left(concat_ws(': ', o.ref || ', ' || o.place, nullif(o.description, '')), 1000));
    update app.issues set merged_into = main.id where merged_into = o.id;
    update app.issues set merged_into = main.id, status = 'rejected', closed_at = now() where id = o.id;
    perform app.log(o, 'merged', main.ref, me.user_id);
    perform app.log(main, 'grouped', o.ref, me.user_id);
    -- The most urgent of them decides, and nobody waits longer than they were told.
    update app.issues set due_at = least(due_at, o.due_at), priority = case when app.rank(o.priority) < app.rank(priority) then o.priority else priority end where id = main.id;
    n := n + 1;
  end loop;
  return n;
end $$;

------------------------------------------------------------ Trouble spots

-- The same problem three times or more within 150 metres in a year. Each cluster is shown once, by the report with most others around it.
create function public.trouble_spots(p_council text default null) returns json language plpgsql stable security definer set search_path = '' as $$
declare me app.staff := app.lead();
begin
  return (with base as materialized (select i.id, i.council_id, i.category, i.lat, i.lng, i.reopened_count, i.created_at from app.issues i
      where app.sees(me, i) and (p_council is null or i.council_id = p_council) and i.status <> 'rejected' and i.category <> 'other' and i.erased_at is null and i.created_at > now() - interval '12 months'),
    pairs as materialized (select a.id, b.id as other, b.created_at, b.reopened_count from base a join base b on a.council_id = b.council_id and a.category = b.category and abs(a.lat - b.lat) < 0.0014 and app.metres(a.lat, a.lng, b.lat, b.lng) <= 150),
    sizes as materialized (select id, count(*) as n, sum(reopened_count) as back, max(created_at) as last_at from pairs group by id having count(*) >= 3)
    select coalesce(json_agg(x), '[]') from (select i.id, i.ref, i.category, i.council_id as council, i.place, i.lat, i.lng, s.n as times, s.back, s.last_at from sizes s join app.issues i on i.id = s.id
      where not exists (select 1 from pairs p join sizes z on z.id = p.other where p.id = s.id and (z.n, z.id) > (s.n, s.id)) order by s.n desc, s.back desc, s.last_at desc limit 8) x);
end $$;

------------------------------------------------------------ The monthly card

-- A whole month in Sri Lanka, 0 for this one so far. Counts only.
create function public.council_month(p_council text, p_back integer default 1) returns json language plpgsql stable security definer set search_path = '' as $$
declare v_month timestamp := date_trunc('month', now() at time zone 'Asia/Colombo') - make_interval(months => p_back); a timestamptz := v_month at time zone 'Asia/Colombo'; b timestamptz := (v_month + interval '1 month') at time zone 'Asia/Colombo';
begin
  if coalesce(p_back, -1) not between 0 and 11 or not exists (select 1 from app.councils where id = p_council) then perform app.fail('bad_input'); end if;
  return (with every as (select * from app.issues where council_id = p_council and status <> 'rejected'), done as (select * from every where fixed_at >= a and fixed_at < b)
    select json_build_object('month', to_char(v_month, 'YYYY-MM'), 'received', (select count(*) from every where created_at >= a and created_at < b), 'fixed', count(*), 'on_time', count(*) filter (where fixed_at <= due_at and reopened_count = 0),
      'days', round(avg(extract(epoch from fixed_at - created_at) / 86400)::numeric, 1), 'before', (select count(*) from every where fixed_at >= a - interval '1 month' and fixed_at < a),
      'thanks', (select count(*) from app.notes where council_id = p_council and kind = 'thanks' and created_at >= a and created_at < b),
      'top', (select coalesce(json_agg(x), '[]') from (select category as id, count(*) as n from done group by 1 order by 2 desc, 1 limit 3) x)) from done);
end $$;

------------------------------------------------------------ Voice notes

create function public.add_voice(p_token text, p_audio text) returns void language plpgsql security definer set search_path = '' as $$
declare r app.reports := app.my_report(p_token); i app.issues; v bytea; v_type text;
begin
  select * into i from app.issues where id = r.issue_id;
  if not r.first or not app.active(i.status) then perform app.fail('changed'); end if;
  if p_audio is null or length(p_audio) > 820000 then perform app.fail('bad_voice'); end if;
  begin v := decode(p_audio, 'base64'); exception when others then perform app.fail('bad_voice'); end;
  -- What the file really is, not what the phone says.
  v_type := case when substring(v from 1 for 4) = '\x1a45dfa3'::bytea then 'audio/webm' when substring(v from 5 for 4) = '\x66747970'::bytea then 'audio/mp4' when substring(v from 1 for 4) = '\x4f676753'::bytea then 'audio/ogg' end;
  if v_type is null or octet_length(v) < 200 then perform app.fail('bad_voice'); end if;
  insert into app.voices (issue_id, data, type) values (i.id, v, v_type) on conflict do nothing;
  if found then perform app.log(i, 'voice_added'); end if;
end $$;
create function app.voice(p_issue uuid) returns json language sql stable set search_path = '' as
  $$ select json_build_object('type', type, 'data', translate(encode(data, 'base64'), E'\n', '')) from app.voices where issue_id = p_issue $$;
create function public.report_voice(p_token text) returns json language plpgsql security definer set search_path = '' as $$
declare r app.reports := app.my_report(p_token);
begin return case when r.first then app.voice(r.issue_id) end; end $$;
create function public.staff_voice(p_id uuid) returns json language plpgsql stable security definer set search_path = '' as $$
declare me app.staff := app.me();
begin
  if not exists (select 1 from app.issues x where x.id = p_id and app.sees(me, x)) then perform app.fail('not_found'); end if;
  return app.voice(p_id);
end $$;
create function public.remove_voice(p_id uuid) returns void language plpgsql security definer set search_path = '' as $$
declare me app.staff := app.lead(); i app.issues := app.staff_issue(me, p_id);
begin
  delete from app.voices where issue_id = i.id;
  if found then perform app.log(i, 'voice_removed', null, me.user_id); end if;
end $$;

------------------------------------------------------------ Alerts and forgetting

create or replace function public.my_alerts(p_staff boolean) returns json language plpgsql stable security definer set search_path = '' as $$
declare v_user uuid := app.user_id(); me app.staff; v_read timestamptz; r json;
begin
  if p_staff then me := app.me(); end if;
  select at into v_read from app.alerts_read where user_id = v_user and staff = p_staff;
  with mine as (
    select i.*, true as first from app.issues i where p_staff and app.sees(me, i) and i.erased_at is null
    union all
    select i.*, bool_or(p.first) from app.issues i join app.reports p on p.issue_id = i.id where not p_staff and p.user_id = v_user and i.erased_at is null group by i.id),
  news as (
    select m.id, m.ref, m.category, e.kind, e.note, e.at from mine m join app.events e on e.issue_id = m.id
    where e.at > now() - interval '30 days' and e.actor is distinct from v_user and e.kind = any (case
      when not p_staff then array['assigned', 'started', 'blocked', 'fix_submitted', 'rejected', 'overdue', 'priority', 'transferred', 'auto_closed', 'auto_confirmed', 'photo_removed', 'voice_removed', 'grouped']
      when me.role = 'field' then array['assigned', 'reopened', 'overdue', 'priority']
      else array['submitted', 'reopened', 'overdue', 'fix_submitted', 'blocked', 'transferred'] end) and (p_staff or e.note is distinct from 'withdrawn')
    union all
    select m.id, m.ref, m.category, 'message', null, g.at from mine m join app.messages g on g.issue_id = m.id
    where g.at > now() - interval '30 days' and m.first and not g.internal and (g.author is null) = p_staff
    union all
    select n.id, null, null, case when p_staff then 'note_new' else 'note_reply' end, n.kind, case when p_staff then n.created_at else n.done_at end from app.notes n
    where case when p_staff then app.sees_note(me, n) and n.created_at > now() - interval '30 days' else n.user_id = v_user and n.reply is not null and n.done_at > now() - interval '30 days' end
    union all
    select n.id, null, null, 'notice', n.title, n.created_at from app.notices n where not p_staff and n.created_at > now() - interval '30 days' and n.ends_on >= (now() at time zone 'Asia/Colombo')::date
      and n.author is distinct from v_user and (n.council_id is null or n.council_id in (select council_id from mine union select council_id from app.follows where user_id = v_user))
    union all
    -- Accepted or finished near a place this person follows. Their own reports are above already.
    select distinct on (i.id, e.kind = 'assigned') i.id, i.ref, i.category, case when e.kind = 'assigned' then 'area_new' else 'area_fixed' end, null, e.at
    from app.follows f join app.issues i on not p_staff and app.in_area(f, i) and i.accepted and i.erased_at is null and i.status <> 'rejected' join app.events e on e.issue_id = i.id
    where f.user_id = v_user and e.kind in ('assigned', 'confirmed', 'auto_confirmed') and e.at > greatest(f.created_at, now() - interval '30 days') and i.id not in (select id from mine))
  select json_build_object('unread', count(*) filter (where at > coalesce(v_read, '-infinity')),
    'rows', (select coalesce(json_agg(x), '[]') from (select n.*, n.at > coalesce(v_read, '-infinity') as unread from news n order by n.at desc limit 30) x)) into r from news;
  return r;
end $$;

create or replace function app.forget_contact() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  delete from app.contact where user_id = old.id;
  delete from app.push where user_id = old.id;
  delete from app.outbox where user_id = old.id;
  delete from app.follows where user_id = old.id;
  return null;
end $$;
create or replace function app.tidy() returns void language plpgsql set search_path = '' as $$
begin
  perform app.tidy_reports();
  delete from app.voices v using app.issues i where i.id = v.issue_id and i.erased_at is not null;
  delete from app.outbox where created_at < now() - interval '30 days';
  delete from app.storms where until < now() - interval '30 days';
end $$;

------------------------------------------------------------ Who may run what

revoke execute on all functions in schema app from public, anon, authenticated;
do $$
declare f record;
  everyone constant text[] := array['street_view', 'get_rounds', 'storm_now', 'council_month', 'add_voice', 'report_voice'];
  signed_in constant text[] := array['my_follows', 'save_follow', 'drop_follow', 'save_round', 'drop_round', 'set_storm', 'issue_context', 'group_issues', 'trouble_spots', 'staff_voice', 'remove_voice'];
begin
  for f in select oid::regprocedure sig, proname from pg_proc where pronamespace = 'public'::regnamespace and proname = any (everyone || signed_in) loop
    execute format('revoke execute on function %s from public, anon, authenticated', f.sig);
    execute format('grant execute on function %s to authenticated', f.sig);
    if f.proname = any (everyone) then execute format('grant execute on function %s to anon', f.sig); end if;
  end loop;
end $$;
