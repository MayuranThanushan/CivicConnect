create function app.fail(p_code text) returns void language plpgsql set search_path = '' as
  $$ begin raise exception using message = p_code, errcode = 'P0001'; end $$;
create function app.hash(p_text text) returns text language sql immutable set search_path = '' as
  $$ select encode(sha256(convert_to(p_text, 'UTF8')), 'hex') $$;
create function app.active(p_status text) returns boolean language sql immutable set search_path = '' as
  $$ select p_status in ('submitted', 'assigned', 'in_progress', 'reopened') $$;
create function app.people(p_issue uuid) returns bigint language sql stable set search_path = '' as
  $$ select count(*) from app.reports where issue_id = p_issue $$;

-- Due at the end of the last working day. Work days are Monday to Friday, minus public holidays.
create function app.add_working_days(p_from timestamptz, p_days integer) returns timestamptz language plpgsql stable set search_path = '' as $$
declare d date := (p_from at time zone 'Asia/Colombo')::date; n integer := 0;
begin
  while n < p_days loop
    d := d + 1;
    if extract(isodow from d) < 6 and not exists (select 1 from app.holidays h where h.day = d) then n := n + 1; end if;
  end loop;
  return ((d + 1)::timestamp at time zone 'Asia/Colombo') - interval '1 second';
end $$;

-- Priority decides the deadline: urgent is the next working day, high takes half the usual time, low takes double.
create function app.due(p_category text, p_priority text, p_from timestamptz) returns timestamptz language sql stable set search_path = '' as $$
  select app.add_working_days(p_from, case p_priority when 'urgent' then 1 when 'high' then ceil(fix_days / 2.0)::integer when 'low' then fix_days * 2 else fix_days end)
  from app.categories where code = p_category $$;
create function app.rank(p_priority text) returns integer language sql immutable set search_path = '' as
  $$ select array_position(array['urgent', 'high', 'normal', 'low'], p_priority) $$;
create function app.metres(a_lat double precision, a_lng double precision, b_lat double precision, b_lng double precision) returns double precision
language sql immutable set search_path = '' as $$ select sqrt(power((a_lat - b_lat) * 111320, 2) + power((a_lng - b_lng) * 111320 * cos(radians(b_lat)), 2)) $$;

create function app.add_photo(p_issue uuid, p_kind text, p_photo text) returns void language plpgsql set search_path = '' as $$
declare b bytea;
begin
  if p_photo is null or length(p_photo) > 540000 then perform app.fail('bad_photo'); end if;
  begin b := decode(p_photo, 'base64'); exception when others then perform app.fail('bad_photo'); end;
  if octet_length(b) not between 100 and 400000 or substring(b from 1 for 3) <> '\xffd8ff'::bytea then perform app.fail('bad_photo'); end if;
  insert into app.photos (issue_id, kind, data) values (p_issue, p_kind, b);
end $$;

create function app.log(p_issue app.issues, p_kind text, p_note text default null, p_actor uuid default null) returns void language sql set search_path = '' as
  $$ insert into app.events (issue_id, kind, note, actor) values (p_issue.id, p_kind, p_note, p_actor) $$;

------------------------------------------------------------ Who is calling

create function app.me() returns app.staff language plpgsql stable set search_path = '' as $$
declare s app.staff; claims json := nullif(current_setting('request.jwt.claims', true), '')::json;
begin
  select * into s from app.staff where user_id = auth.uid() and active;
  if not found then perform app.fail('not_allowed'); end if;
  if s.two_step and coalesce(claims ->> 'aal', '') <> 'aal2' then perform app.fail('two_step'); end if;
  return s;
end $$;
create function app.lead() returns app.staff language plpgsql stable set search_path = '' as $$
declare me app.staff := app.me();
begin
  if me.role = 'field' then perform app.fail('not_allowed'); end if;
  return me;
end $$;
create function app.boss() returns app.staff language plpgsql stable set search_path = '' as $$
declare me app.staff := app.me();
begin
  if me.role not in ('manager', 'admin') then perform app.fail('not_allowed'); end if;
  return me;
end $$;

-- The one rule for which complaints a staff member may see. Field workers: accepted jobs of their department that are theirs or nobody's yet.
create function app.sees(p_me app.staff, i app.issues) returns boolean language sql stable set search_path = '' as $$
  select (p_me.council_id is null or i.council_id = p_me.council_id) and (p_me.department is null or i.department = p_me.department)
    and (p_me.role <> 'field' or (i.accepted and (i.assignee is null or i.assignee = p_me.user_id))) $$;

-- One issue the staff member may see, locked so that two people cannot change it at once.
create function app.staff_issue(p_me app.staff, p_id uuid) returns app.issues language plpgsql set search_path = '' as $$
declare i app.issues;
begin
  select * into i from app.issues x where x.id = p_id and app.sees(p_me, x) for update;
  if not found then perform app.fail('not_found'); end if;
  return i;
end $$;

-- A person opens their report with its private link, or with its reference when signed in to the account it belongs to.
create function app.my_report(p_token text) returns app.reports language plpgsql set search_path = '' as $$
declare r app.reports;
begin
  if p_token ~ '^[A-Z]{3,4}-[0-9]+$' then
    select x.* into r from app.reports x join app.issues i on i.id = x.issue_id where i.ref = p_token and x.user_id = auth.uid() order by x.first desc, x.created_at limit 1;
  else select * into r from app.reports where token_hash = app.hash(p_token); end if;
  if r.id is null then perform app.fail('not_found'); end if;
  perform 1 from app.issues where id = r.issue_id for update;
  -- Read again now that nobody else can change it.
  select * into r from app.reports where id = r.id;
  return r;
end $$;

-- Locks the phone's token and returns the issue it already belongs to, if any, so a retry never makes a second report.
create function app.used_token(p_token text) returns app.issues language plpgsql set search_path = '' as $$
declare i app.issues;
begin
  if p_token is null or p_token !~ '^[A-Za-z0-9_-]{43}$' then perform app.fail('bad_input'); end if;
  perform pg_advisory_xact_lock(hashtextextended(app.hash(p_token), 0));
  select x.* into i from app.issues x join app.reports r on r.issue_id = x.id where r.token_hash = app.hash(p_token);
  return i;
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
  select count(*) into n from app.reports r join app.issues i on i.id = r.issue_id where i.council_id = p_council and r.created_at > now() - interval '1 day';
  if n >= 300 then perform app.fail('too_many'); end if;
  return v_hash;
end $$;

create function app.new_issue(p_council text, p_category text, p_lat double precision, p_lng double precision, p_place text, p_description text, p_photo text, p_by_staff boolean)
returns app.issues language plpgsql set search_path = '' as $$
declare c app.councils; cat app.categories; i app.issues; n integer;
begin
  select * into c from app.councils where id = p_council;
  if not found then perform app.fail('bad_input'); end if;
  select * into cat from app.categories where code = p_category and active;
  if not found or p_lat is null or p_lng is null or length(trim(coalesce(p_place, ''))) not between 1 and 120 or length(coalesce(p_description, '')) > 1000
    or (p_category = 'other' and trim(coalesce(p_description, '')) = '') then perform app.fail('bad_input'); end if;
  if not (p_lat between 5.85 and 9.9 and p_lng between 79.4 and 82) or app.metres(p_lat, p_lng, c.lat, c.lng) > c.radius_km * 1000 then perform app.fail('outside_area'); end if;
  update app.councils set next_no = next_no + 1 where id = c.id returning next_no - 1 into n;
  insert into app.issues (council_id, ref, category, department, priority, lat, lng, place, description, due_at, by_staff)
  values (c.id, c.ref_prefix || '-' || n, cat.code, cat.department, cat.priority, p_lat, p_lng, trim(p_place), trim(coalesce(p_description, '')),
    app.due(cat.code, cat.priority, now()), p_by_staff) returning * into i;
  if p_photo is not null then perform app.add_photo(i.id, 'before', p_photo); end if;
  return i;
end $$;

------------------------------------------------------------ The clock

-- 0: on time. 1: late, for the officer. 2: late for three working days, for the council manager.
create function app.late_step(p_due timestamptz, p_now timestamptz) returns integer language sql stable set search_path = '' as $$
  select case when p_now <= p_due then 0 when p_now <= app.add_working_days(p_due, 2) then 1 else 2 end $$;

-- Safe to run at any time and as often as you like: each step is recorded once.
create function app.run_clock(p_council text default null) returns void language plpgsql set search_path = '' as $$
declare i app.issues; v_step integer; v_yes boolean;
begin
  for i in select * from app.issues where app.active(status) and late_step < 2 and due_at < now() and (p_council is null or council_id = p_council) for update skip locked loop
    v_step := app.late_step(i.due_at, now());
    for n in i.late_step + 1 .. v_step loop perform app.log(i, 'overdue', n::text); end loop;
    update app.issues set late_step = v_step where id = i.id and late_step <> v_step;
  end loop;
  for i in select * from app.issues where status = 'fix_submitted' and fixed_at < now() - interval '7 days' and (p_council is null or council_id = p_council) for update skip locked loop
    select exists (select 1 from app.reports where issue_id = i.id and said_fixed) into v_yes;
    update app.issues set status = case when v_yes then 'closed' else 'unconfirmed' end, closed_at = now() where id = i.id;
    perform app.log(i, case when v_yes then 'auto_confirmed' else 'auto_closed' end);
  end loop;
end $$;

-- Erases personal details once they are no longer needed. Safe to run at any time.
create function app.tidy() returns void language plpgsql set search_path = '' as $$
declare old uuid[];
begin
  update app.reports set ip_hash = null where ip_hash is not null and created_at < now() - interval '1 day';
  select array_agg(i.id) into old from app.issues i, app.settings s where i.erased_at is null and i.closed_at < now() - make_interval(months => s.keep_months);
  delete from app.photos where issue_id = any (old);
  delete from app.messages where issue_id = any (old);
  -- A new random value ends the private link for good.
  update app.reports set user_id = null, token_hash = app.hash(gen_random_uuid()::text || gen_random_uuid()::text) where issue_id = any (old);
  update app.issues set place = '', description = '', lat = round(lat::numeric, 2), lng = round(lng::numeric, 2), erased_at = now() where id = any (old);
end $$;

------------------------------------------------------------ Everyone

create function public.get_places() returns json language sql stable security definer set search_path = '' as $$
  select json_build_object(
    'districts', (select json_agg(d order by d.name) from app.districts d),
    'councils', (select json_agg(json_build_object('id', id, 'district', district, 'kind', kind, 'name', name, 'name_si', name_si, 'name_ta', name_ta,
      'lat', lat, 'lng', lng, 'radius_km', radius_km) order by kind = 'desk', name) from app.councils),
    'departments', (select json_agg(id order by sort) from app.departments),
    'categories', (select json_agg(json_build_object('code', code, 'department', department, 'fix_days', fix_days, 'priority', priority) order by sort) from app.categories where active)) $$;

create function public.public_stats() returns json language sql stable security definer set search_path = '' as $$
  select json_build_object('received', count(*), 'open', count(*) filter (where app.active(status)), 'fixed', count(*) filter (where status in ('closed', 'unconfirmed')))
  from app.issues where status <> 'rejected' $$;

-- Anyone with a reference number sees progress only: no place, words, photo or people.
create function public.check_ref(p_ref text) returns json language plpgsql stable security definer set search_path = '' as $$
declare r json;
begin
  select json_build_object('ref', ref, 'category', category, 'council', council_id, 'status', status, 'priority', priority, 'created_at', created_at, 'due_at', due_at,
    'updated_at', (select max(at) from app.events where issue_id = i.id)) into r from app.issues i where ref = upper(trim(p_ref));
  if r is null then perform app.fail('not_found'); end if;
  return r;
end $$;

-- Open problems of the same kind within 40 metres. No words or photos: nobody has checked them yet.
create function public.nearby_issues(p_category text, p_lat double precision, p_lng double precision) returns json language sql stable security definer set search_path = '' as $$
  select coalesce(json_agg(json_build_object('id', id, 'category', category, 'created_at', created_at, 'people', app.people(id), 'metres', round(metres)) order by metres), '[]')
  from (select i.*, app.metres(i.lat, i.lng, p_lat, p_lng) metres from app.issues i
    where i.category = p_category and app.active(i.status) and i.lat between p_lat - 0.001 and p_lat + 0.001 order by metres limit 3) x where metres <= 40 $$;

create function public.create_report(p_token text, p_council text, p_category text, p_lat double precision, p_lng double precision, p_place text, p_description text, p_photo text)
returns json language plpgsql security definer set search_path = '' as $$
declare i app.issues := app.used_token(p_token); v_ip_hash text;
begin
  if i.id is null then
    v_ip_hash := app.check_limits(p_council);
    i := app.new_issue(p_council, p_category, p_lat, p_lng, p_place, p_description, p_photo, false);
    insert into app.reports (issue_id, token_hash, ip_hash, user_id) values (i.id, app.hash(p_token), v_ip_hash, auth.uid());
    perform app.log(i, 'submitted');
  end if;
  return json_build_object('ref', i.ref);
end $$;

create function public.join_report(p_token text, p_issue uuid) returns json language plpgsql security definer set search_path = '' as $$
declare i app.issues := app.used_token(p_token); v_ip_hash text;
begin
  if i.id is null then
    select * into i from app.issues where id = p_issue and app.active(status) for update;
    if not found then perform app.fail('changed'); end if;
    v_ip_hash := app.check_limits(i.council_id);
    insert into app.reports (issue_id, token_hash, ip_hash, user_id, first) values (i.id, app.hash(p_token), v_ip_hash, auth.uid(), false);
    perform app.log(i, 'joined');
  end if;
  return json_build_object('ref', i.ref, 'category', i.category);
end $$;

-- Neighbours never get the first person's words or messages, and get the place and photo only once an officer has accepted the report.
create function public.track_report(p_token text) returns json language plpgsql security definer set search_path = '' as $$
declare r app.reports := app.my_report(p_token); i app.issues;
begin
  select * into i from app.issues where id = r.issue_id;
  return json_build_object('ref', i.ref, 'category', i.category, 'council', i.council_id, 'department', i.department, 'priority', i.priority, 'status', i.status, 'due_at', i.due_at, 'created_at', i.created_at,
    'place', case when r.first or i.accepted then i.place else '' end, 'description', case when r.first then i.description else '' end,
    'people', app.people(i.id), 'first', r.first, 'answered', r.said_fixed, 'rating', r.rating, 'in_account', r.user_id is not null,
    'events', (select json_agg(json_build_object('kind', kind, 'note', note, 'at', at) order by id) from app.events where issue_id = i.id),
    'messages', (select coalesce(json_agg(json_build_object('body', body, 'at', at, 'staff', author is not null) order by id), '[]') from app.messages where issue_id = i.id and r.first and not internal),
    'photos', (select coalesce(json_agg(json_build_object('id', id, 'kind', kind) order by created_at), '[]') from app.photos where issue_id = i.id and (r.first or i.accepted)));
end $$;

create function public.report_photo(p_token text, p_photo uuid) returns text language plpgsql security definer set search_path = '' as $$
declare r app.reports := app.my_report(p_token); v text;
begin
  select translate(encode(p.data, 'base64'), E'\n', '') into v from app.photos p join app.issues i on i.id = p.issue_id
  where p.id = p_photo and p.issue_id = r.issue_id and (r.first or i.accepted);
  if v is null then perform app.fail('not_found'); end if;
  return v;
end $$;

-- The first reporter's yes closes the job. A neighbour's yes is kept for the clock. Anyone's no reopens it.
create function public.answer_fix(p_token text, p_fixed boolean) returns void language plpgsql security definer set search_path = '' as $$
declare r app.reports := app.my_report(p_token); i app.issues;
begin
  select * into i from app.issues where id = r.issue_id;
  if p_fixed is null then perform app.fail('bad_input'); end if;
  if i.status <> 'fix_submitted' or r.said_fixed then perform app.fail('changed'); end if;
  if not p_fixed then
    update app.issues set status = 'reopened', fixed_at = null, reopened_count = reopened_count + 1, late_step = 0, due_at = app.due(i.category, i.priority, now()) where id = i.id;
    update app.reports set said_fixed = false where issue_id = i.id;
    perform app.log(i, 'reopened');
  else
    update app.reports set said_fixed = true where id = r.id;
    if r.first then update app.issues set status = 'closed', closed_at = now() where id = i.id; end if;
    perform app.log(i, case when r.first then 'confirmed' else 'others_confirmed' end);
  end if;
end $$;

create function public.rate_fix(p_token text, p_rating integer) returns void language plpgsql security definer set search_path = '' as $$
declare r app.reports := app.my_report(p_token);
begin
  if p_rating is null or p_rating not between 1 and 5 then perform app.fail('bad_input'); end if;
  update app.reports set rating = p_rating where id = r.id and first and rating is null and exists (select 1 from app.issues where id = r.issue_id and status = 'closed');
  if not found then perform app.fail('changed'); end if;
end $$;

create function public.send_message(p_token text, p_body text) returns void language plpgsql security definer set search_path = '' as $$
declare r app.reports := app.my_report(p_token);
begin
  if length(trim(coalesce(p_body, ''))) not between 1 and 1000 then perform app.fail('bad_input'); end if;
  if not r.first or not exists (select 1 from app.issues where id = r.issue_id and (app.active(status) or status = 'fix_submitted')) then perform app.fail('changed'); end if;
  if (select count(*) from app.messages where issue_id = r.issue_id and author is null and at > now() - interval '1 day') >= 10 then perform app.fail('too_many'); end if;
  insert into app.messages (issue_id, body) values (r.issue_id, trim(p_body));
end $$;

------------------------------------------------------------ Citizens with an account

create function app.citizen_name(p_user uuid) returns text language sql stable set search_path = '' as $$
  select coalesce((select name from app.citizens where user_id = p_user), left(trim((select raw_user_meta_data ->> 'name' from auth.users where id = p_user)), 80)) $$;

create function app.user_id() returns uuid language plpgsql stable set search_path = '' as $$
begin
  if auth.uid() is null then perform app.fail('not_allowed'); end if;
  return auth.uid();
end $$;

create function public.my_account() returns json language plpgsql stable security definer set search_path = '' as $$
declare v_user uuid := app.user_id();
begin
  return json_build_object('name', coalesce(app.citizen_name(v_user), ''), 'phone', (select phone from app.citizens where user_id = v_user),
    'email', (select email from auth.users where id = v_user), 'staff', (select role from app.staff where user_id = v_user and active));
end $$;

create function public.save_account(p_name text, p_phone text) returns void language plpgsql security definer set search_path = '' as $$
declare v_user uuid := app.user_id(); v_phone text := nullif(regexp_replace(coalesce(p_phone, ''), '[ -]', '', 'g'), '');
begin
  if length(trim(coalesce(p_name, ''))) not between 1 and 80 or v_phone !~ '^(0|\+94)[0-9]{9}$' then perform app.fail('bad_input'); end if;
  insert into app.citizens values (v_user, trim(p_name), v_phone) on conflict (user_id) do update set name = excluded.name, phone = excluded.phone;
end $$;

create function public.my_reports() returns json language plpgsql stable security definer set search_path = '' as $$
declare v_user uuid := app.user_id();
begin
  return (select coalesce(json_agg(x), '[]') from (
    select i.ref, i.category, i.council_id as council, i.status, i.priority, i.created_at, i.due_at, app.active(i.status) and i.due_at < now() as overdue,
      case when bool_or(r.first) or i.accepted then i.place else '' end as place,
      bool_or(r.first) and coalesce((select m.author is not null from app.messages m where m.issue_id = i.id and not m.internal order by m.id desc limit 1), false) as reply
    from app.reports r join app.issues i on i.id = r.issue_id where r.user_id = v_user group by i.id order by i.created_at desc limit 200) x);
end $$;

-- Puts reports made on this phone before signing in into the account. Reports already in an account stay there.
create function public.claim_reports(p_tokens text[]) returns integer language plpgsql security definer set search_path = '' as $$
declare v_user uuid := app.user_id(); n integer;
begin
  if cardinality(p_tokens) > 50 then perform app.fail('bad_input'); end if;
  update app.reports set user_id = v_user where user_id is null and token_hash in (select app.hash(t) from unnest(p_tokens) t);
  get diagnostics n = row_count;
  return n;
end $$;

------------------------------------------------------------ Staff: complaints

create function public.my_profile() returns json language plpgsql stable security definer set search_path = '' as $$
declare me app.staff := app.me();
begin
  return json_build_object('id', me.user_id, 'name', me.name, 'role', me.role, 'council', me.council_id, 'department', me.department);
end $$;

create function public.list_issues(p_view text, p_council text default null, p_department text default null, p_priority text default null, p_search text default null)
returns json language plpgsql security definer set search_path = '' as $$
declare me app.staff := app.me(); v_find text := lower(trim(coalesce(p_search, ''))); r json;
begin
  if p_view is null or p_view not in ('new', 'open', 'waiting', 'closed') then perform app.fail('bad_input'); end if;
  perform app.run_clock(me.council_id);
  with mine as (
    select i.*, case when i.status = 'submitted' then 'new' when app.active(i.status) then 'open' when i.status = 'fix_submitted' then 'waiting' else 'closed' end as v
    from app.issues i where app.sees(me, i) and (p_council is null or i.council_id = p_council) and (p_department is null or i.department = p_department)
      and (p_priority is null or i.priority = p_priority) and (v_find = '' or position(v_find in lower(i.ref || ' ' || i.place)) > 0))
  select json_build_object('counts', json_build_object('new', count(*) filter (where v = 'new'), 'open', count(*) filter (where v = 'open'),
      'waiting', count(*) filter (where v = 'waiting'), 'closed', count(*) filter (where v = 'closed')),
    'rows', (select coalesce(json_agg(x), '[]') from (
      select m.id, m.ref, m.category, m.council_id as council, m.department, m.priority, m.place, m.status, m.due_at, m.created_at, app.people(m.id) as people,
        app.active(m.status) and m.due_at < now() as overdue, (select name from app.staff s where s.user_id = m.assignee) as assignee,
        coalesce((select g.author is null from app.messages g where g.issue_id = m.id and not g.internal order by g.id desc limit 1), false) as unanswered
      from mine m where m.v = p_view
      order by case when p_view = 'closed' then m.closed_at end desc, app.rank(m.priority), m.due_at limit 100) x)) into r from mine;
  return r;
end $$;

create function public.get_issue(p_id uuid) returns json language plpgsql security definer set search_path = '' as $$
declare me app.staff := app.me(); i app.issues := app.staff_issue(me, p_id);
begin
  return json_build_object('id', i.id, 'ref', i.ref, 'category', i.category, 'council', i.council_id, 'department', i.department, 'priority', i.priority, 'place', i.place, 'description', i.description,
    'status', i.status, 'lat', i.lat, 'lng', i.lng, 'assignee_id', i.assignee, 'assignee', (select name from app.staff where user_id = i.assignee), 'due_at', i.due_at, 'created_at', i.created_at,
    'reopened_count', i.reopened_count, 'people', app.people(i.id), 'overdue', app.active(i.status) and i.due_at < now(),
    -- Only officers and above may contact the person, and only if that person gave their details.
    'contact', case when me.role <> 'field' then (select json_build_object('name', app.citizen_name(r.user_id), 'phone', (select phone from app.citizens where user_id = r.user_id))
      from app.reports r where r.issue_id = i.id and r.first and r.user_id is not null) end,
    'crew', case when me.role <> 'field' then (select coalesce(json_agg(json_build_object('id', user_id, 'name', name, 'department', department) order by name), '[]')
      from app.staff where council_id = i.council_id and role = 'field' and active) else '[]' end,
    'messages', (select coalesce(json_agg(json_build_object('body', m.body, 'at', m.at, 'staff', m.author is not null, 'internal', m.internal, 'name', s.name) order by m.id), '[]')
      from app.messages m left join app.staff s on s.user_id = m.author where m.issue_id = i.id),
    'events', (select json_agg(json_build_object('kind', e.kind, 'note', e.note, 'at', e.at, 'actor', s.name) order by e.id)
      from app.events e left join app.staff s on s.user_id = e.actor where e.issue_id = i.id),
    'photos', (select coalesce(json_agg(json_build_object('id', id, 'kind', kind) order by created_at), '[]') from app.photos where issue_id = i.id));
end $$;

create function public.staff_photo(p_photo uuid) returns text language plpgsql stable security definer set search_path = '' as $$
declare me app.staff := app.me(); r text;
begin
  select translate(encode(p.data, 'base64'), E'\n', '') into r from app.photos p join app.issues i on i.id = p.issue_id where p.id = p_photo and app.sees(me, i);
  if r is null then perform app.fail('not_found'); end if;
  return r;
end $$;

create function public.assign_issue(p_id uuid, p_department text, p_person uuid default null) returns void language plpgsql security definer set search_path = '' as $$
declare me app.staff := app.lead(); i app.issues := app.staff_issue(me, p_id); v_name text;
begin
  if not exists (select 1 from app.departments where id = p_department) then perform app.fail('bad_input'); end if;
  if p_person is not null then
    select name into v_name from app.staff where user_id = p_person and role = 'field' and active and council_id = i.council_id and department = p_department;
    if v_name is null then perform app.fail('bad_input'); end if;
  end if;
  if i.status not in ('submitted', 'reopened', 'assigned') then perform app.fail('changed'); end if;
  update app.issues set status = 'assigned', accepted = true, department = p_department, assignee = p_person where id = i.id;
  perform app.log(i, 'assigned', p_department, me.user_id);
end $$;

create function public.set_priority(p_id uuid, p_priority text) returns void language plpgsql security definer set search_path = '' as $$
declare me app.staff := app.lead(); i app.issues := app.staff_issue(me, p_id); v_from timestamptz; v_due timestamptz;
begin
  if app.rank(p_priority) is null then perform app.fail('bad_input'); end if;
  if not app.active(i.status) then perform app.fail('changed'); end if;
  if p_priority = i.priority then return; end if;
  -- Count from when the work was asked for, not from now, so that changing priority cannot be used to gain time.
  select coalesce(max(at), i.created_at) into v_from from app.events where issue_id = i.id and kind = 'reopened';
  v_due := app.due(i.category, p_priority, v_from);
  update app.issues set priority = p_priority, due_at = v_due, late_step = case when v_due > now() then 0 else late_step end where id = i.id;
  perform app.log(i, 'priority', p_priority, me.user_id);
end $$;

create function public.transfer_issue(p_id uuid, p_council text) returns void language plpgsql security definer set search_path = '' as $$
declare me app.staff := app.lead(); i app.issues := app.staff_issue(me, p_id);
begin
  if p_council = i.council_id or not exists (select 1 from app.councils where id = p_council) then perform app.fail('bad_input'); end if;
  if i.status not in ('submitted', 'reopened', 'assigned') then perform app.fail('changed'); end if;
  update app.issues set council_id = p_council, status = 'submitted', accepted = false, assignee = null where id = i.id;
  perform app.log(i, 'transferred', p_council, me.user_id);
end $$;

create function public.start_issue(p_id uuid) returns void language plpgsql security definer set search_path = '' as $$
declare me app.staff := app.me(); i app.issues := app.staff_issue(me, p_id);
begin
  if i.status <> 'assigned' then perform app.fail('changed'); end if;
  update app.issues set status = 'in_progress', assignee = case when me.role = 'field' then me.user_id else assignee end where id = i.id;
  perform app.log(i, 'started', null, me.user_id);
end $$;

create function public.block_issue(p_id uuid, p_reason text) returns void language plpgsql security definer set search_path = '' as $$
declare me app.staff := app.me(); i app.issues := app.staff_issue(me, p_id);
begin
  if coalesce(p_reason, '') not in ('materials', 'vehicle', 'access', 'weather', 'other_agency') then perform app.fail('bad_input'); end if;
  if i.status not in ('assigned', 'in_progress') then perform app.fail('changed'); end if;
  perform app.log(i, 'blocked', p_reason, me.user_id);
end $$;

create function public.submit_fix(p_id uuid, p_photo text, p_reason text) returns void language plpgsql security definer set search_path = '' as $$
declare me app.staff := app.me(); i app.issues := app.staff_issue(me, p_id);
begin
  if p_photo is null and coalesce(p_reason, '') not in ('unsafe', 'dark', 'no_camera') then perform app.fail('bad_input'); end if;
  if i.status <> 'in_progress' then perform app.fail('changed'); end if;
  if p_photo is not null then perform app.add_photo(i.id, 'after', p_photo); end if;
  update app.issues set status = 'fix_submitted', fixed_at = now() where id = i.id;
  perform app.log(i, 'fix_submitted', case when p_photo is null then p_reason end, me.user_id);
end $$;

create function public.reject_issue(p_id uuid, p_reason text) returns void language plpgsql security definer set search_path = '' as $$
declare me app.staff := app.lead(); i app.issues := app.staff_issue(me, p_id);
begin
  if coalesce(p_reason, '') not in ('not_found', 'not_council', 'duplicate', 'unsuitable') then perform app.fail('bad_input'); end if;
  if i.status <> 'submitted' then perform app.fail('changed'); end if;
  update app.issues set status = 'rejected', closed_at = now() where id = i.id;
  perform app.log(i, 'rejected', p_reason, me.user_id);
end $$;

create function public.staff_message(p_id uuid, p_body text, p_internal boolean) returns void language plpgsql security definer set search_path = '' as $$
declare me app.staff := app.me(); i app.issues := app.staff_issue(me, p_id);
begin
  if p_internal is null or length(trim(coalesce(p_body, ''))) not between 1 and 1000 then perform app.fail('bad_input'); end if;
  if me.role = 'field' and not p_internal then perform app.fail('not_allowed'); end if;
  if i.erased_at is not null then perform app.fail('changed'); end if;
  insert into app.messages (issue_id, author, internal, body) values (i.id, me.user_id, p_internal, trim(p_body));
end $$;

-- A complaint taken by phone or at the counter.
create function public.staff_report(p_token text, p_council text, p_category text, p_lat double precision, p_lng double precision, p_place text, p_description text, p_photo text)
returns json language plpgsql security definer set search_path = '' as $$
declare me app.staff := app.lead(); i app.issues := app.used_token(p_token);
begin
  if me.council_id is not null and coalesce(i.council_id, p_council) <> me.council_id then perform app.fail('bad_input'); end if;
  if i.id is null then
    i := app.new_issue(p_council, p_category, p_lat, p_lng, p_place, p_description, p_photo, true);
    insert into app.reports (issue_id, token_hash) values (i.id, app.hash(p_token));
    perform app.log(i, 'submitted', 'by_staff', me.user_id);
  end if;
  return json_build_object('ref', i.ref);
end $$;

create function public.remove_photo(p_photo uuid, p_reason text) returns void language plpgsql security definer set search_path = '' as $$
declare me app.staff := app.lead(); i app.issues;
begin
  if coalesce(p_reason, '') not in ('person', 'plate', 'unsuitable') then perform app.fail('bad_input'); end if;
  select x.* into i from app.issues x join app.photos p on p.issue_id = x.id where p.id = p_photo and app.sees(me, x) for update of x;
  if not found then perform app.fail('not_found'); end if;
  delete from app.photos where id = p_photo;
  perform app.log(i, 'photo_removed', p_reason, me.user_id);
end $$;

------------------------------------------------------------ Results

create function public.get_dashboard(p_council text default null) returns json language plpgsql security definer set search_path = '' as $$
declare me app.staff := app.lead(); v_days constant integer := 30; r json;
begin
  perform app.run_clock(me.council_id);
  with every as (
    select i.*, app.active(i.status) as is_open, app.active(i.status) and i.due_at < now() as is_late, i.created_at > now() - make_interval(days => v_days) as is_recent
    from app.issues i where app.sees(me, i) and (p_council is null or i.council_id = p_council) and i.status <> 'rejected'),
  -- Decided: we already know whether it was done on time and stayed fixed.
  decided as (select reopened_count = 0 and status in ('closed', 'unconfirmed') and fixed_at <= due_at as good from every
    where is_recent and (status in ('closed', 'unconfirmed') or reopened_count > 0 or is_late or (status = 'fix_submitted' and fixed_at > due_at)))
  select json_build_object('days', v_days, 'decided', (select count(*) from decided), 'on_time', (select count(*) from decided where good),
    'received', count(*) filter (where is_recent), 'open', count(*) filter (where is_open), 'overdue', count(*) filter (where is_late), 'waiting', count(*) filter (where status = 'fix_submitted'),
    'confirmed', count(*) filter (where is_recent and status = 'closed'), 'unconfirmed', count(*) filter (where is_recent and status = 'unconfirmed'),
    'reopened', count(*) filter (where is_recent and reopened_count > 0),
    'rated', (select count(*) from app.reports p join every e on e.id = p.issue_id where p.rating is not null and e.is_recent),
    'happy', (select count(*) from app.reports p join every e on e.id = p.issue_id where p.rating >= 4 and e.is_recent),
    'priorities', json_build_object('urgent', count(*) filter (where is_open and priority = 'urgent'), 'high', count(*) filter (where is_open and priority = 'high'),
      'normal', count(*) filter (where is_open and priority = 'normal'), 'low', count(*) filter (where is_open and priority = 'low')),
    'departments', (select coalesce(json_agg(x), '[]') from (select department as id, count(*) filter (where is_recent) as received, count(*) filter (where is_open) as open, count(*) filter (where is_late) as overdue,
        count(*) filter (where is_recent and status in ('closed', 'unconfirmed')) as fixed from every group by department order by 4 desc, 3 desc) x),
    'councils', (select coalesce(json_agg(x), '[]') from (select council_id as id, count(*) filter (where is_recent) as received, count(*) filter (where is_open) as open, count(*) filter (where is_late) as overdue,
        count(*) filter (where is_recent and status in ('closed', 'unconfirmed')) as fixed from every where me.council_id is null group by council_id order by 4 desc, 3 desc) x),
    'categories', (select coalesce(json_agg(x), '[]') from (select category as id, count(*) as received from every where is_recent group by category order by 2 desc, 1) x),
    'attention', (select coalesce(json_agg(x), '[]') from (select e.id, e.ref, e.category, e.council_id as council, e.department, e.priority, e.place, e.due_at, e.late_step, e.reopened_count,
        (select note from app.events v where v.issue_id = e.id and v.kind = 'blocked' order by v.id desc limit 1) as reason
      from every e where is_late or (is_open and reopened_count >= 2) order by app.rank(priority), late_step desc, due_at limit 50) x))
  into r from every;
  return r;
end $$;

-- One line per complaint, with nothing written by citizens.
create function public.get_export(p_council text default null) returns json language plpgsql security definer set search_path = '' as $$
declare me app.staff := app.lead();
begin
  perform app.run_clock(me.council_id);
  return (select coalesce(json_agg(x), '[]') from (
    select i.ref, i.council_id as council, i.department, i.category, i.priority, i.status, case when i.by_staff then 'staff' else 'online' end as taken_by, i.created_at, i.due_at,
      (select min(at) from app.events e where e.issue_id = i.id and e.kind = 'assigned') as assigned_at, i.fixed_at, i.closed_at,
      i.reopened_count, app.people(i.id) as people, (select rating from app.reports r where r.issue_id = i.id and r.first) as rating
    from app.issues i where app.sees(me, i) and (p_council is null or i.council_id = p_council) order by i.created_at) x);
end $$;

------------------------------------------------------------ Managers and administrators

create function public.list_staff() returns json language plpgsql stable security definer set search_path = '' as $$
declare me app.staff := app.boss();
begin
  return (select coalesce(json_agg(x), '[]') from (select s.user_id as id, s.name, u.email, s.role, s.council_id as council, s.department, s.active, s.user_id = me.user_id as me
    from app.staff s left join auth.users u on u.id = s.user_id where me.council_id is null or s.council_id = me.council_id order by s.active desc, s.name) x);
end $$;

-- Gives a role to someone who has already made an account, or changes the role they have.
create function public.save_staff(p_email text, p_name text, p_role text, p_council text, p_department text) returns void language plpgsql security definer set search_path = '' as $$
declare me app.staff := app.boss(); v_user uuid; old app.staff;
begin
  if p_role is null or p_role not in ('field', 'officer', 'manager', 'admin') or length(trim(coalesce(p_name, ''))) not between 1 and 80 then perform app.fail('bad_input'); end if;
  if me.role = 'manager' and (p_role = 'admin' or p_council is distinct from me.council_id) then perform app.fail('not_allowed'); end if;
  if p_role = 'admin' then p_council := null; elsif not exists (select 1 from app.councils where id = p_council) then perform app.fail('bad_input'); end if;
  if p_role in ('manager', 'admin') then p_department := null; end if;
  if (p_role = 'field' and p_department is null) or (p_department is not null and not exists (select 1 from app.departments where id = p_department)) then perform app.fail('bad_input'); end if;
  select id into v_user from auth.users where lower(email) = lower(trim(p_email)) and email_confirmed_at is not null;
  if v_user is null then perform app.fail('no_account'); end if;
  select * into old from app.staff where user_id = v_user for update;
  -- Nobody changes their own role, and a manager cannot take over someone from another council.
  if v_user = me.user_id or (me.role = 'manager' and old.user_id is not null and old.council_id is distinct from me.council_id) then perform app.fail('not_allowed'); end if;
  insert into app.staff (user_id, council_id, name, role, department) values (v_user, p_council, trim(p_name), p_role, p_department)
  on conflict (user_id) do update set council_id = excluded.council_id, name = excluded.name, role = excluded.role, department = excluded.department, active = true;
  if old.user_id is not null then update app.issues set assignee = null where assignee = v_user and app.active(status); end if;
end $$;

create function public.set_staff_active(p_user uuid, p_active boolean) returns void language plpgsql security definer set search_path = '' as $$
declare me app.staff := app.boss();
begin
  if p_active is null or p_user = me.user_id then perform app.fail('not_allowed'); end if;
  update app.staff set active = p_active where user_id = p_user and (me.council_id is null or council_id = me.council_id);
  if not found then perform app.fail('not_found'); end if;
  -- Their open jobs go back to the whole department, so nothing is left with someone who cannot sign in.
  if not p_active then update app.issues set assignee = null where assignee = p_user and app.active(status); end if;
end $$;

create function app.admin() returns app.staff language plpgsql stable set search_path = '' as $$
declare me app.staff := app.me();
begin
  if me.role <> 'admin' then perform app.fail('not_allowed'); end if;
  return me;
end $$;

create function public.add_council(p_name text, p_name_si text, p_name_ta text, p_kind text, p_district text, p_prefix text, p_lat double precision, p_lng double precision, p_radius integer)
returns void language plpgsql security definer set search_path = '' as $$
declare me app.staff := app.admin();
begin
  if length(trim(coalesce(p_name, ''))) not between 2 and 80 or coalesce(p_kind, '') not in ('municipal', 'urban', 'pradeshiya') or coalesce(p_prefix, '') !~ '^[A-Z]{3,4}$'
    or not exists (select 1 from app.districts where id = p_district) or coalesce(p_radius, 0) not between 1 and 60
    or p_lat is null or p_lng is null or not (p_lat between 5.85 and 9.9 and p_lng between 79.4 and 82) then perform app.fail('bad_input'); end if;
  if exists (select 1 from app.councils where ref_prefix = p_prefix or lower(name) = lower(trim(p_name))) then perform app.fail('taken'); end if;
  insert into app.councils (id, district, kind, name, name_si, name_ta, ref_prefix, lat, lng, radius_km)
  values (lower(p_prefix), p_district, p_kind, trim(p_name), nullif(trim(p_name_si), ''), nullif(trim(p_name_ta), ''), p_prefix, p_lat, p_lng, p_radius);
end $$;

create function public.save_category(p_code text, p_fix_days integer, p_priority text) returns void language plpgsql security definer set search_path = '' as $$
declare me app.staff := app.admin();
begin
  if coalesce(p_fix_days, 0) not between 1 and 60 or app.rank(p_priority) is null then perform app.fail('bad_input'); end if;
  update app.categories set fix_days = p_fix_days, priority = p_priority where code = p_code;
  if not found then perform app.fail('bad_input'); end if;
end $$;

------------------------------------------------------------ Who may run what

revoke execute on all functions in schema app from public, anon, authenticated;
do $$
declare f record;
  everyone constant text[] := array['get_places', 'public_stats', 'check_ref', 'nearby_issues', 'create_report', 'join_report', 'track_report', 'report_photo', 'answer_fix', 'rate_fix', 'send_message'];
  signed_in constant text[] := array['my_account', 'save_account', 'my_reports', 'claim_reports', 'my_profile', 'list_issues', 'get_issue', 'staff_photo', 'assign_issue', 'set_priority', 'transfer_issue',
    'start_issue', 'block_issue', 'submit_fix', 'reject_issue', 'staff_message', 'staff_report', 'remove_photo', 'get_dashboard', 'get_export', 'list_staff', 'save_staff', 'set_staff_active', 'add_council', 'save_category'];
begin
  for f in select oid::regprocedure sig, proname from pg_proc where pronamespace = 'public'::regnamespace and proname = any (everyone || signed_in) loop
    execute format('revoke execute on function %s from public, anon, authenticated', f.sig);
    execute format('grant execute on function %s to authenticated', f.sig);
    if f.proname = any (everyone) then execute format('grant execute on function %s to anon', f.sig); end if;
  end loop;
end $$;
