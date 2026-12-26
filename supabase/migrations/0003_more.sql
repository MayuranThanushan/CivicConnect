-- Public map and results, council notices, alerts, extra photos, bulk work and richer figures for staff.

create table app.notices (
  id uuid primary key default gen_random_uuid(), council_id text references app.councils, kind text not null check (kind in ('info', 'works', 'warning')),
  title text not null, body text not null, ends_on date not null, author uuid references app.staff on update cascade, created_at timestamptz not null default now());
create table app.alerts_read (user_id uuid not null, staff boolean not null, at timestamptz not null default now(), primary key (user_id, staff));
alter table app.notices enable row level security;
alter table app.alerts_read enable row level security;

------------------------------------------------------------ Everyone

-- Only complaints an officer has accepted. No street, words or photo, and the spot is rounded to about 100 metres.
create function public.public_issues(p_district text default null, p_category text default null, p_state text default null) returns json language sql stable security definer set search_path = '' as $$
  select coalesce(json_agg(x), '[]') from (
    select i.id, i.ref, i.category, i.council_id as council, i.status, i.priority, i.created_at, i.fixed_at, app.people(i.id) as people, round(i.lat::numeric, 3)::float8 as lat, round(i.lng::numeric, 3)::float8 as lng
    from app.issues i join app.councils c on c.id = i.council_id
    where i.accepted and i.erased_at is null and i.status <> 'rejected' and (p_district is null or c.district = p_district) and (p_category is null or i.category = p_category)
      and (p_state is null or (p_state = 'open') = app.active(i.status))
    order by coalesce(case when p_state = 'fixed' then i.fixed_at end, i.created_at) desc limit 500) x $$;

-- The overview below replaces the three simple counts.
drop function public.public_stats();
create function app.weekly(p_ids uuid[]) returns json language sql stable set search_path = '' as $$
  select json_agg(json_build_object('week', w::date, 'received', (select count(*) from app.issues where id = any (p_ids) and created_at >= w and created_at < w + interval '7 days'),
    'fixed', (select count(*) from app.issues where id = any (p_ids) and fixed_at >= w and fixed_at < w + interval '7 days')) order by w)
  from generate_series(date_trunc('day', now()) - interval '83 days', now(), interval '7 days') w $$;

-- Counts only. "Fixed" means work was finished and nobody has reopened it since.
create function public.public_overview(p_district text default null) returns json language sql stable security definer set search_path = '' as $$
  with every as (select i.*, c.district, app.active(i.status) as is_open from app.issues i join app.councils c on c.id = i.council_id
    where i.status <> 'rejected' and i.created_at > now() - interval '12 months' and (p_district is null or c.district = p_district))
  select json_build_object('received', count(*), 'open', count(*) filter (where is_open), 'fixed', count(fixed_at),
    'on_time', count(*) filter (where fixed_at <= due_at and reopened_count = 0), 'days', round(avg(extract(epoch from fixed_at - created_at) / 86400)::numeric, 1),
    'rating', (select round(avg(r.rating), 1) from app.reports r join every e on e.id = r.issue_id), 'rated', (select count(r.rating) from app.reports r join every e on e.id = r.issue_id),
    'weeks', app.weekly(array_agg(id)),
    'districts', (select coalesce(json_agg(x), '[]') from (select district as id, count(*) as received, count(*) filter (where is_open) as open, count(fixed_at) as fixed from every group by 1 order by 2 desc, 1) x),
    'councils', (select coalesce(json_agg(x), '[]') from (select council_id as id, count(*) as received, count(*) filter (where is_open) as open, count(fixed_at) as fixed,
      round(avg(extract(epoch from fixed_at - created_at) / 86400)::numeric, 1) as days from every group by 1 order by 2 desc, 1) x),
    'categories', (select coalesce(json_agg(x), '[]') from (select category as id, count(*) as received from every group by 1 order by 2 desc, 1) x))
  from every $$;

create function public.get_notices(p_district text default null) returns json language sql stable security definer set search_path = '' as $$
  select coalesce(json_agg(x), '[]') from (select n.id, n.council_id as council, n.kind, n.title, n.body, n.ends_on, n.created_at from app.notices n left join app.councils c on c.id = n.council_id
    where n.ends_on >= (now() at time zone 'Asia/Colombo')::date and (p_district is null or c.district is null or c.district = p_district) order by n.kind = 'warning' desc, n.created_at desc limit 30) x $$;

-- The first reporter can add photos while the work is open, up to three in all.
create function public.add_evidence(p_token text, p_photo text) returns void language plpgsql security definer set search_path = '' as $$
declare r app.reports := app.my_report(p_token); i app.issues;
begin
  select * into i from app.issues where id = r.issue_id for update;
  if not r.first or not app.active(i.status) then perform app.fail('changed'); end if;
  if (select count(*) from app.photos where issue_id = i.id and kind = 'before') >= 3 then perform app.fail('too_many'); end if;
  perform app.add_photo(i.id, 'before', p_photo);
  perform app.log(i, 'photo_added');
end $$;

------------------------------------------------------------ Alerts

-- What other people did on complaints this person follows (or works on), newest first.
create function public.my_alerts(p_staff boolean) returns json language plpgsql stable security definer set search_path = '' as $$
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
      when not p_staff then array['assigned', 'started', 'blocked', 'fix_submitted', 'rejected', 'overdue', 'priority', 'transferred', 'auto_closed', 'auto_confirmed', 'photo_removed']
      when me.role = 'field' then array['assigned', 'reopened', 'overdue', 'priority']
      else array['submitted', 'reopened', 'overdue', 'fix_submitted', 'blocked', 'transferred'] end)
    union all
    select m.id, m.ref, m.category, 'message', null, g.at from mine m join app.messages g on g.issue_id = m.id
    where g.at > now() - interval '30 days' and m.first and not g.internal and (g.author is null) = p_staff)
  select json_build_object('unread', count(*) filter (where at > coalesce(v_read, '-infinity')),
    'rows', (select coalesce(json_agg(x), '[]') from (select n.*, n.at > coalesce(v_read, '-infinity') as unread from news n order by n.at desc limit 30) x)) into r from news;
  return r;
end $$;
create function public.read_alerts(p_staff boolean) returns void language plpgsql security definer set search_path = '' as $$
begin
  insert into app.alerts_read values (app.user_id(), p_staff, now()) on conflict (user_id, staff) do update set at = now();
end $$;

------------------------------------------------------------ Staff

-- Replaces the first version: adds a board and map view, quick filters, sorting and further pages.
drop function public.list_issues(text, text, text, text, text);
create function public.list_issues(p_view text, p_council text default null, p_department text default null, p_priority text default null, p_search text default null,
  p_flag text default null, p_sort text default null, p_offset integer default 0) returns json language plpgsql security definer set search_path = '' as $$
declare me app.staff := app.me(); v_find text := lower(trim(coalesce(p_search, ''))); r json;
begin
  if p_view is null or p_view not in ('new', 'open', 'waiting', 'closed', 'all', 'active') or coalesce(p_flag, 'late') not in ('late', 'unassigned', 'unanswered', 'mine')
    or coalesce(p_sort, 'priority') not in ('priority', 'due', 'newest') or coalesce(p_offset, -1) < 0 then perform app.fail('bad_input'); end if;
  perform app.run_clock(me.council_id);
  with found as (
    select i.*, case when i.status = 'submitted' then 'new' when app.active(i.status) then 'open' when i.status = 'fix_submitted' then 'waiting' else 'closed' end as v,
      app.active(i.status) and i.due_at < now() as overdue, coalesce((select g.author is null from app.messages g where g.issue_id = i.id and not g.internal order by g.id desc limit 1), false) as unanswered
    from app.issues i where app.sees(me, i) and (p_council is null or i.council_id = p_council) and (p_department is null or i.department = p_department)
      and (p_priority is null or i.priority = p_priority) and (v_find = '' or position(v_find in lower(i.ref || ' ' || i.place)) > 0)),
  mine as (select * from found where p_flag is null or case p_flag when 'late' then overdue when 'unanswered' then unanswered when 'mine' then assignee = me.user_id else app.active(status) and assignee is null end)
  select json_build_object('counts', json_build_object('new', count(*) filter (where v = 'new'), 'open', count(*) filter (where v = 'open'),
      'waiting', count(*) filter (where v = 'waiting'), 'closed', count(*) filter (where v = 'closed'), 'all', count(*), 'active', count(*) filter (where v <> 'closed')),
    'rows', (select coalesce(json_agg(x), '[]') from (
      select m.id, m.ref, m.category, m.council_id as council, m.department, m.priority, m.place, m.status, m.due_at, m.created_at, m.lat, m.lng, app.people(m.id) as people,
        m.overdue, m.unanswered, (select name from app.staff s where s.user_id = m.assignee) as assignee
      from mine m where p_view = 'all' or m.v = p_view or (p_view = 'active' and m.v <> 'closed')
      order by case when p_sort = 'newest' then m.created_at end desc, case when p_view = 'closed' and p_sort is null then m.closed_at end desc,
        case when coalesce(p_sort, 'priority') = 'priority' then app.rank(m.priority) end, m.due_at, m.id limit case when p_view = 'active' then 300 else 50 end offset p_offset) x)) into r from mine;
  return r;
end $$;

-- All or nothing: if one of them has just changed, none are touched.
create function public.bulk_update(p_ids uuid[], p_priority text default null, p_department text default null, p_person uuid default null) returns integer language plpgsql security definer set search_path = '' as $$
declare me app.staff := app.lead(); v_id uuid; n integer := 0;
begin
  if coalesce(cardinality(p_ids), 0) not between 1 and 100 or (p_priority is null) = (p_department is null) then perform app.fail('bad_input'); end if;
  for v_id in select distinct x from unnest(p_ids) x order by x loop
    if p_priority is not null then perform public.set_priority(v_id, p_priority); else perform public.assign_issue(v_id, p_department, p_person); end if;
    n := n + 1;
  end loop;
  return n;
end $$;

create function public.get_insights(p_council text default null) returns json language plpgsql stable security definer set search_path = '' as $$
declare me app.staff := app.lead(); r json;
begin
  with every as (select i.* from app.issues i where app.sees(me, i) and (p_council is null or i.council_id = p_council) and i.status <> 'rejected')
  select json_build_object('weeks', app.weekly(array_agg(id)),
    'received', json_build_array(count(*) filter (where created_at > now() - interval '30 days'), count(*) filter (where created_at between now() - interval '60 days' and now() - interval '30 days')),
    'fixed', json_build_array(count(*) filter (where fixed_at > now() - interval '30 days'), count(*) filter (where fixed_at between now() - interval '60 days' and now() - interval '30 days')),
    'days', json_build_array(round(avg(extract(epoch from fixed_at - created_at) / 86400) filter (where fixed_at > now() - interval '30 days')::numeric, 1),
      round(avg(extract(epoch from fixed_at - created_at) / 86400) filter (where fixed_at between now() - interval '60 days' and now() - interval '30 days')::numeric, 1)),
    'unassigned', count(*) filter (where app.active(status) and assignee is null),
    'districts', case when me.council_id is null then (select coalesce(json_agg(x), '[]') from (select c.district as id, count(*) filter (where app.active(e.status)) as open from every e join app.councils c on c.id = e.council_id group by 1) x) end,
    'crew', (select coalesce(json_agg(x), '[]') from (select s.user_id as id, s.name, s.department, s.council_id as council, count(e.id) filter (where app.active(e.status)) as open,
        count(e.id) filter (where app.active(e.status) and e.due_at < now()) as overdue, count(e.id) filter (where e.fixed_at > now() - interval '30 days') as fixed
      from app.staff s left join every e on e.assignee = s.user_id where s.role = 'field' and s.active and (me.council_id is null or s.council_id = me.council_id) and (p_council is null or s.council_id = p_council)
        and (me.department is null or s.department = me.department) group by s.user_id order by 5 desc, s.name limit 12) x),
    'recent', (select coalesce(json_agg(x), '[]') from (select e.id, e.ref, e.category, v.kind, v.note, v.at, s.name as actor from app.events v join every e on e.id = v.issue_id left join app.staff s on s.user_id = v.actor order by v.id desc limit 8) x))
  into r from every;
  return r;
end $$;

create function public.list_notices() returns json language plpgsql stable security definer set search_path = '' as $$
declare me app.staff := app.lead();
begin
  return (select coalesce(json_agg(x), '[]') from (select n.id, n.council_id as council, n.kind, n.title, n.body, n.ends_on, n.created_at, s.name as author, n.ends_on < (now() at time zone 'Asia/Colombo')::date as ended
    from app.notices n left join app.staff s on s.user_id = n.author where me.council_id is null or n.council_id = me.council_id order by n.created_at desc limit 100) x);
end $$;
-- Only an administrator can write to the whole country.
create function public.post_notice(p_council text, p_kind text, p_title text, p_body text, p_ends_on date) returns void language plpgsql security definer set search_path = '' as $$
declare me app.staff := app.boss(); v_today date := (now() at time zone 'Asia/Colombo')::date;
begin
  if me.council_id is not null and p_council is distinct from me.council_id then perform app.fail('not_allowed'); end if;
  if coalesce(p_kind, '') not in ('info', 'works', 'warning') or length(trim(coalesce(p_title, ''))) not between 3 and 100 or length(trim(coalesce(p_body, ''))) not between 3 and 600
    or p_ends_on is null or p_ends_on not between v_today and v_today + 90 or (p_council is not null and not exists (select 1 from app.councils where id = p_council)) then perform app.fail('bad_input'); end if;
  insert into app.notices (council_id, kind, title, body, ends_on, author) values (p_council, p_kind, trim(p_title), trim(p_body), p_ends_on, me.user_id);
end $$;
create function public.remove_notice(p_id uuid) returns void language plpgsql security definer set search_path = '' as $$
declare me app.staff := app.boss();
begin
  delete from app.notices where id = p_id and (me.council_id is null or council_id = me.council_id);
  if not found then perform app.fail('not_found'); end if;
end $$;

------------------------------------------------------------ Who may run what

revoke execute on all functions in schema app from public, anon, authenticated;
do $$
declare f record;
  everyone constant text[] := array['public_issues', 'public_overview', 'get_notices', 'add_evidence'];
  signed_in constant text[] := array['my_alerts', 'read_alerts', 'list_issues', 'bulk_update', 'get_insights', 'list_notices', 'post_notice', 'remove_notice'];
begin
  for f in select oid::regprocedure sig, proname from pg_proc where pronamespace = 'public'::regnamespace and proname = any (everyone || signed_in) loop
    execute format('revoke execute on function %s from public, anon, authenticated', f.sig);
    execute format('grant execute on function %s to authenticated', f.sig);
    if f.proname = any (everyone) then execute format('grant execute on function %s to anon', f.sig); end if;
  end loop;
end $$;
