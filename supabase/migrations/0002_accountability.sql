-- Late work is raised, neighbours join one report, unanswered fixes close, and management sees results.

alter table app.categories add column escalate_days integer not null default 3 check (escalate_days between 1 and 60);
alter table app.issues add column late_step integer not null default 0 check (late_step between 0 and 2);
alter table app.issues drop constraint issues_status_check;
alter table app.issues add constraint issues_status_check
  check (status in ('submitted', 'assigned', 'in_progress', 'fix_submitted', 'closed', 'unconfirmed', 'reopened', 'rejected'));
alter table app.reports add column first boolean not null default true;
alter table app.reports add column said_fixed boolean not null default false;
create unique index on app.reports (issue_id) where first;

create function app.active(p_status text) returns boolean language sql immutable set search_path = '' as
  $$ select p_status in ('submitted', 'assigned', 'in_progress', 'reopened') $$;

create function app.people(p_issue uuid) returns bigint language sql stable set search_path = '' as
  $$ select count(*) from app.reports where issue_id = p_issue $$;

-- 0: on time. 1: late, for the supervisor. 2: late for p_days working days, for the head of department.
create function app.late_step(p_council text, p_days integer, p_due timestamptz, p_now timestamptz) returns integer
language sql stable set search_path = '' as $$
  select case when p_now <= p_due then 0 when p_now <= app.add_working_days(p_council, p_due, p_days - 1) then 1 else 2 end $$;

-- Safe to run at any time and as often as you like: each step is recorded once.
create function app.run_clock(p_council text default null) returns void language plpgsql set search_path = '' as $$
declare i app.issues; v_step integer; v_yes boolean;
begin
  for i in select * from app.issues where app.active(status) and late_step < 2 and due_at < now()
    and (p_council is null or council_id = p_council) for update skip locked loop
    select app.late_step(i.council_id, c.escalate_days, i.due_at, now()) into v_step
      from app.categories c where c.council_id = i.council_id and c.code = i.category;
    for n in i.late_step + 1 .. v_step loop perform app.log(i, 'overdue', n::text); end loop;
    update app.issues set late_step = v_step where id = i.id and late_step <> v_step;
  end loop;
  for i in select * from app.issues where status = 'fix_submitted' and fixed_at < now() - interval '7 days'
    and (p_council is null or council_id = p_council) for update skip locked loop
    select exists (select 1 from app.reports where issue_id = i.id and said_fixed) into v_yes;
    update app.issues set status = case when v_yes then 'closed' else 'unconfirmed' end, closed_at = now() where id = i.id;
    perform app.log(i, case when v_yes then 'auto_confirmed' else 'auto_closed' end);
  end loop;
end $$;

-- Limits on new reports. Returns a scrambled form of the caller's address.
create function app.check_limits(p_council text) returns text language plpgsql set search_path = '' as $$
declare h json := nullif(current_setting('request.headers', true), '')::json; v_ip text; v_hash text; n integer;
begin
  v_ip := coalesce(h ->> 'cf-connecting-ip', split_part(h ->> 'x-forwarded-for', ',', 1));
  if v_ip <> '' then
    select app.hash(salt || v_ip) into v_hash from app.settings;
    perform pg_advisory_xact_lock(hashtextextended(v_hash, 1));
    select count(*) into n from app.reports where ip_hash = v_hash and created_at > now() - interval '1 hour';
    if n >= 10 then perform app.fail('too_many'); end if;
  end if;
  select count(*) into n from app.reports where council_id = p_council and created_at > now() - interval '1 day';
  if n >= 300 then perform app.fail('too_many'); end if;
  return v_hash;
end $$;

-- Locks the phone's token and returns the issue it already belongs to, if any.
create function app.used_token(p_token text) returns app.issues language plpgsql set search_path = '' as $$
declare i app.issues;
begin
  if p_token is null or p_token !~ '^[A-Za-z0-9_-]{43}$' then perform app.fail('bad_input'); end if;
  perform pg_advisory_xact_lock(hashtextextended(app.hash(p_token), 0));
  select x.* into i from app.issues x join app.reports r on r.issue_id = x.id where r.token_hash = app.hash(p_token);
  return i;
end $$;

------------------------------------------------------------ Residents

create or replace function public.create_report(p_council text, p_token text, p_category text, p_lat double precision, p_lng double precision,
  p_place text, p_description text, p_photo text) returns json language plpgsql security definer set search_path = '' as $$
declare c app.councils; cat app.categories; i app.issues := app.used_token(p_token); v_ip_hash text; n integer;
begin
  if i.id is not null then return json_build_object('ref', i.ref); end if;
  select * into c from app.councils where id = p_council;
  if not found then perform app.fail('bad_input'); end if;
  select * into cat from app.categories where council_id = c.id and code = p_category and active;
  if not found or p_lat is null or p_lng is null or length(trim(coalesce(p_place, ''))) not between 1 and 120
    or length(coalesce(p_description, '')) > 500 then perform app.fail('bad_input'); end if;
  if not (p_lat between c.south and c.north and p_lng between c.west and c.east) then perform app.fail('outside_area'); end if;
  v_ip_hash := app.check_limits(c.id);
  update app.councils set next_no = next_no + 1 where id = c.id returning next_no - 1 into n;
  insert into app.issues (council_id, ref, category, lat, lng, place, description, due_at)
  values (c.id, c.ref_prefix || '-' || n, p_category, p_lat, p_lng, trim(p_place), trim(coalesce(p_description, '')),
    app.add_working_days(c.id, now(), cat.fix_days)) returning * into i;
  insert into app.reports (council_id, issue_id, token_hash, ip_hash) values (c.id, i.id, app.hash(p_token), v_ip_hash);
  perform app.add_photo(c.id, i.id, 'before', p_photo);
  perform app.log(i, 'submitted');
  return json_build_object('ref', i.ref);
end $$;

-- Open problems within 40 metres. No words or photos: nobody has checked them yet.
create function public.nearby_issues(p_council text, p_lat double precision, p_lng double precision) returns json
language sql stable security definer set search_path = '' as $$
  select coalesce(json_agg(json_build_object('id', id, 'category', category, 'status', status, 'created_at', created_at,
    'people', app.people(id), 'metres', round(metres)) order by metres), '[]')
  from (select i.*, sqrt(power((i.lat - p_lat) * 111320, 2) + power((i.lng - p_lng) * 111320 * cos(radians(p_lat)), 2)) metres
    from app.issues i where i.council_id = p_council and app.active(i.status) order by metres limit 3) x
  where metres <= 40 $$;

create function public.join_report(p_council text, p_token text, p_issue uuid) returns json language plpgsql security definer set search_path = '' as $$
declare i app.issues := app.used_token(p_token); v_ip_hash text;
begin
  if i.id is null then
    select * into i from app.issues where id = p_issue and council_id = p_council and app.active(status) for update;
    if not found then perform app.fail('changed'); end if;
    v_ip_hash := app.check_limits(i.council_id);
    insert into app.reports (council_id, issue_id, token_hash, ip_hash, first) values (i.council_id, i.id, app.hash(p_token), v_ip_hash, false);
    perform app.log(i, 'joined');
  end if;
  return json_build_object('ref', i.ref, 'category', i.category);
end $$;

-- What one reporter may see. Neighbours never get the first person's words, and get the place
-- and "before" photo only once an officer has accepted the report by giving it to a team.
create or replace function public.track_report(p_token text) returns json language plpgsql security definer set search_path = '' as $$
declare i app.issues := app.token_issue(p_token); r app.reports;
begin
  select * into r from app.reports where token_hash = app.hash(p_token);
  return json_build_object('ref', i.ref, 'category', i.category, 'status', i.status, 'due_at', i.due_at, 'created_at', i.created_at,
    'place', case when r.first or i.team_id is not null then i.place else '' end, 'description', case when r.first then i.description else '' end,
    'people', app.people(i.id), 'first', r.first, 'answered', r.said_fixed,
    'events', (select json_agg(json_build_object('kind', kind, 'note', note, 'at', at) order by id) from app.events where issue_id = i.id),
    'photos', (select coalesce(json_agg(json_build_object('id', id, 'kind', kind) order by created_at), '[]') from app.photos
      where issue_id = i.id and (r.first or i.team_id is not null)));
end $$;

create or replace function public.report_photo(p_token text, p_photo uuid) returns text language plpgsql security definer set search_path = '' as $$
declare i app.issues := app.token_issue(p_token); v text;
begin
  select translate(encode(p.data, 'base64'), E'\n', '') into v from app.photos p join app.reports r on r.issue_id = p.issue_id
  where p.id = p_photo and p.issue_id = i.id and r.token_hash = app.hash(p_token) and (r.first or i.team_id is not null);
  if v is null then perform app.fail('not_found'); end if;
  return v;
end $$;

-- The first reporter's yes closes the job. A neighbour's yes is kept for the clock. Anyone's no reopens it.
create or replace function public.answer_fix(p_token text, p_fixed boolean) returns void language plpgsql security definer set search_path = '' as $$
declare i app.issues := app.token_issue(p_token); r app.reports; v_days integer;
begin
  if p_fixed is null then perform app.fail('bad_input'); end if;
  select * into r from app.reports where token_hash = app.hash(p_token);
  if i.status <> 'fix_submitted' or r.said_fixed then perform app.fail('changed'); end if;
  if not p_fixed then
    select fix_days into v_days from app.categories where council_id = i.council_id and code = i.category;
    update app.issues set status = 'reopened', fixed_at = null, reopened_count = reopened_count + 1, late_step = 0,
      due_at = app.add_working_days(i.council_id, now(), v_days) where id = i.id;
    update app.reports set said_fixed = false where issue_id = i.id;
    perform app.log(i, 'reopened');
  else
    update app.reports set said_fixed = true where id = r.id;
    if r.first then update app.issues set status = 'closed', closed_at = now() where id = i.id; end if;
    perform app.log(i, case when r.first then 'confirmed' else 'others_confirmed' end);
  end if;
end $$;

------------------------------------------------------------ Staff

create or replace function public.list_issues(p_view text) returns json language plpgsql volatile security definer set search_path = '' as $$
declare me app.staff := app.me(); s text[];
begin
  s := case p_view when 'open' then array['submitted', 'assigned', 'in_progress', 'reopened'] when 'waiting' then array['fix_submitted']
    when 'closed' then array['closed', 'unconfirmed', 'rejected'] end;
  if s is null then perform app.fail('bad_input'); end if;
  perform app.run_clock(me.council_id);
  return (select coalesce(json_agg(x), '[]') from (
    select i.id, i.ref, i.category, i.place, i.status, i.lat, i.lng, i.due_at, i.created_at, t.name as team, app.people(i.id) as people,
      app.active(i.status) and i.due_at < now() as overdue
    from app.issues i left join app.teams t on t.council_id = i.council_id and t.id = i.team_id
    where i.council_id = me.council_id and i.status = any (s) and (me.role <> 'field' or i.team_id = me.team_id)
    order by case when p_view = 'closed' then null else i.due_at end, i.created_at desc limit 200) x);
end $$;

create or replace function public.get_issue(p_id uuid) returns json language plpgsql security definer set search_path = '' as $$
declare me app.staff := app.me(); i app.issues := app.staff_issue(me, p_id);
begin
  return json_build_object('id', i.id, 'ref', i.ref, 'category', i.category, 'place', i.place, 'description', i.description, 'status', i.status,
    'lat', i.lat, 'lng', i.lng, 'team_id', i.team_id, 'due_at', i.due_at, 'created_at', i.created_at, 'reopened_count', i.reopened_count,
    'people', app.people(i.id), 'overdue', app.active(i.status) and i.due_at < now(),
    'team', (select name from app.teams where council_id = i.council_id and id = i.team_id),
    'events', (select json_agg(json_build_object('kind', e.kind, 'note', e.note, 'at', e.at, 'actor', s.name) order by e.id)
      from app.events e left join app.staff s on s.user_id = e.actor where e.issue_id = i.id),
    'photos', (select coalesce(json_agg(json_build_object('id', id, 'kind', kind) order by created_at), '[]') from app.photos where issue_id = i.id));
end $$;

create function public.get_dashboard() returns json language plpgsql security definer set search_path = '' as $$
declare me app.staff := app.me(); v_days constant integer := 30; r json;
begin
  if me.role = 'field' then perform app.fail('not_allowed'); end if;
  perform app.run_clock(me.council_id);
  with every as (
    select i.*, app.active(i.status) as is_open, app.active(i.status) and i.due_at < now() as is_late,
      i.created_at > now() - make_interval(days => v_days) as is_recent
    from app.issues i where i.council_id = me.council_id and i.status <> 'rejected'),
  -- Decided: we already know whether it was done on time and stayed fixed.
  decided as (select reopened_count = 0 and status in ('closed', 'unconfirmed') and fixed_at <= due_at as good from every
    where is_recent and (status in ('closed', 'unconfirmed') or reopened_count > 0 or is_late or (status = 'fix_submitted' and fixed_at > due_at)))
  select json_build_object('days', v_days,
    'decided', (select count(*) from decided), 'on_time', (select count(*) from decided where good),
    'open', count(*) filter (where is_open), 'overdue', count(*) filter (where is_late), 'waiting', count(*) filter (where status = 'fix_submitted'),
    'confirmed', count(*) filter (where is_recent and status = 'closed'), 'unconfirmed', count(*) filter (where is_recent and status = 'unconfirmed'),
    'reopened', count(*) filter (where is_recent and reopened_count > 0),
    'teams', (select coalesce(json_agg(json_build_object('name', t.name,
        'open', (select count(*) from every e where e.team_id = t.id and is_open), 'overdue', (select count(*) from every e where e.team_id = t.id and is_late),
        'confirmed', (select count(*) from every e where e.team_id = t.id and is_recent and status = 'closed'),
        'unconfirmed', (select count(*) from every e where e.team_id = t.id and is_recent and status = 'unconfirmed')) order by t.id), '[]')
      from app.teams t where t.council_id = me.council_id),
    'attention', (select coalesce(json_agg(x), '[]') from (select e.id, e.ref, e.category, e.place, e.due_at, e.late_step, e.reopened_count, app.people(e.id) as people,
        (select name from app.teams t where t.council_id = e.council_id and t.id = e.team_id) as team,
        (select note from app.events v where v.issue_id = e.id and v.kind = 'blocked' order by v.id desc limit 1) as reason
      from every e where is_late or (is_open and reopened_count >= 2) order by late_step desc, due_at limit 50) x),
    'recent', (select coalesce(json_agg(x), '[]') from (select e.id, e.ref, e.category, e.place, e.created_at, e.fixed_at,
        (select json_agg(json_build_object('id', p.id, 'kind', p.kind) order by p.created_at) from app.photos p where p.issue_id = e.id) as photos
      from every e where is_recent and status = 'closed' order by closed_at desc limit 4) x))
  into r from every;
  return r;
end $$;

------------------------------------------------------------ Who may run what

revoke execute on all functions in schema app from public;
revoke execute on function public.nearby_issues(text, double precision, double precision), public.join_report(text, text, uuid), public.get_dashboard()
  from public, anon, authenticated;
grant execute on function public.nearby_issues(text, double precision, double precision), public.join_report(text, text, uuid) to anon, authenticated;
grant execute on function public.get_dashboard() to authenticated;
