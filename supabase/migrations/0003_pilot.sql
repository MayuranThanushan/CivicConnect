-- What a real pilot needs: two-step sign-in, reports taken by staff, photo removal, ratings, export and erasing old details.

alter table app.councils add column two_step boolean not null default true;
alter table app.councils add column keep_months integer not null default 12 check (keep_months between 1 and 120);
alter table app.issues add column by_staff boolean not null default false;
alter table app.issues add column erased_at timestamptz;
alter table app.reports add column rating integer check (rating between 1 and 5);
-- After a restore, sign-in accounts have new ids. This lets a staff row take its new id and keep its history.
alter table app.events drop constraint events_actor_fkey, add foreign key (actor) references app.staff on update cascade;
-- Only that automatic step may touch the log, and only the link itself. Depth 1 is a direct edit.
create or replace function app.keep_log() returns trigger language plpgsql set search_path = '' as $$ begin
  if tg_op = 'UPDATE' and pg_trigger_depth() > 1 and to_jsonb(new) - 'actor' = to_jsonb(old) - 'actor' and new.actor is not null then return new; end if;
  raise exception 'The activity log cannot be changed';
end $$;

create or replace function app.me() returns app.staff language plpgsql stable set search_path = '' as $$
declare s app.staff; claims json := nullif(current_setting('request.jwt.claims', true), '')::json;
begin
  select * into s from app.staff where user_id = auth.uid() and active;
  if not found then perform app.fail('not_allowed'); end if;
  if coalesce(claims ->> 'aal', '') <> 'aal2' and (select two_step from app.councils where id = s.council_id) then perform app.fail('two_step'); end if;
  return s;
end $$;

create function app.lead() returns app.staff language plpgsql stable set search_path = '' as $$
declare me app.staff := app.me();
begin
  if me.role = 'field' then perform app.fail('not_allowed'); end if;
  return me;
end $$;

-- Erases personal details once they are no longer needed. Safe to run at any time.
create function app.tidy() returns void language plpgsql set search_path = '' as $$
declare old uuid[];
begin
  update app.reports set ip_hash = null where ip_hash is not null and created_at < now() - interval '1 day';
  select array_agg(i.id) into old from app.issues i join app.councils c on c.id = i.council_id
    where i.erased_at is null and i.closed_at < now() - make_interval(months => c.keep_months);
  delete from app.photos where issue_id = any (old);
  -- A new random value ends the private link for good.
  update app.reports set token_hash = app.hash(gen_random_uuid()::text || gen_random_uuid()::text) where issue_id = any (old);
  update app.issues set place = '', description = '', lat = round(lat::numeric, 2), lng = round(lng::numeric, 2), erased_at = now() where id = any (old);
end $$;

------------------------------------------------------------ Residents

alter function public.track_report(text) rename to track_core;
alter function public.track_core(text) set schema app;
create function public.track_report(p_token text) returns json language sql security definer set search_path = '' as $$
  select (app.track_core(p_token)::jsonb || jsonb_build_object('rating', (select rating from app.reports where token_hash = app.hash(p_token))))::json $$;

create function public.rate_fix(p_token text, p_rating integer) returns void language plpgsql security definer set search_path = '' as $$
declare i app.issues := app.token_issue(p_token);
begin
  if p_rating is null or p_rating not between 1 and 5 then perform app.fail('bad_input'); end if;
  update app.reports set rating = p_rating where token_hash = app.hash(p_token) and first and rating is null and i.status = 'closed';
  if not found then perform app.fail('changed'); end if;
end $$;

------------------------------------------------------------ Staff

-- A report taken by phone or at the counter.
create function public.staff_report(p_token text, p_category text, p_lat double precision, p_lng double precision,
  p_place text, p_description text, p_photo text) returns json language plpgsql security definer set search_path = '' as $$
declare me app.staff := app.lead(); i app.issues := app.used_token(p_token); c app.councils; v_days integer; n integer;
begin
  if i.id is not null then
    if i.council_id <> me.council_id then perform app.fail('bad_input'); end if;
    return json_build_object('ref', i.ref, 'id', i.id);
  end if;
  select * into c from app.councils where id = me.council_id;
  select fix_days into v_days from app.categories where council_id = c.id and code = p_category and active;
  if v_days is null or p_lat is null or p_lng is null or length(trim(coalesce(p_place, ''))) not between 1 and 120
    or length(coalesce(p_description, '')) > 500 then perform app.fail('bad_input'); end if;
  if not (p_lat between c.south and c.north and p_lng between c.west and c.east) then perform app.fail('outside_area'); end if;
  update app.councils set next_no = next_no + 1 where id = c.id returning next_no - 1 into n;
  insert into app.issues (council_id, ref, category, lat, lng, place, description, due_at, by_staff)
  values (c.id, c.ref_prefix || '-' || n, p_category, p_lat, p_lng, trim(p_place), trim(coalesce(p_description, '')),
    app.add_working_days(c.id, now(), v_days), true) returning * into i;
  insert into app.reports (council_id, issue_id, token_hash) values (c.id, i.id, app.hash(p_token));
  if p_photo is not null then perform app.add_photo(c.id, i.id, 'before', p_photo); end if;
  perform app.log(i, 'submitted', 'by_staff', me.user_id);
  return json_build_object('ref', i.ref, 'id', i.id);
end $$;

create function public.remove_photo(p_photo uuid, p_reason text) returns void language plpgsql security definer set search_path = '' as $$
declare me app.staff := app.lead(); i app.issues;
begin
  if coalesce(p_reason, '') not in ('person', 'plate', 'unsuitable') then perform app.fail('bad_input'); end if;
  select x.* into i from app.issues x join app.photos p on p.issue_id = x.id where p.id = p_photo and x.council_id = me.council_id for update of x;
  if not found then perform app.fail('not_found'); end if;
  delete from app.photos where id = p_photo;
  perform app.log(i, 'photo_removed', p_reason, me.user_id);
end $$;

alter function public.get_dashboard() rename to dashboard_core;
alter function public.dashboard_core() set schema app;
create function public.get_dashboard() returns json language plpgsql security definer set search_path = '' as $$
declare r jsonb := app.dashboard_core()::jsonb; me app.staff := app.lead();
begin
  return (select r || jsonb_build_object('rated', count(*), 'happy', count(*) filter (where rating >= 4))
    from app.reports where council_id = me.council_id and rating is not null and created_at > now() - interval '30 days');
end $$;

-- One line per report, with nothing written by residents.
create function public.get_export() returns json language plpgsql security definer set search_path = '' as $$
declare me app.staff := app.lead();
begin
  perform app.run_clock(me.council_id);
  return (select coalesce(json_agg(x), '[]') from (
    select i.ref, i.category, i.status, t.name as team, case when i.by_staff then 'staff' else 'online' end as taken_by, i.created_at, i.due_at,
      (select min(at) from app.events e where e.issue_id = i.id and e.kind = 'assigned') as assigned_at, i.fixed_at, i.closed_at,
      i.reopened_count, app.people(i.id) as people, (select rating from app.reports r where r.issue_id = i.id and r.first) as rating
    from app.issues i left join app.teams t on t.council_id = i.council_id and t.id = i.team_id
    where i.council_id = me.council_id order by i.created_at) x);
end $$;

------------------------------------------------------------ Who may run what

revoke execute on all functions in schema app from public, anon, authenticated;
do $$ declare f record; begin
  for f in select oid::regprocedure sig, proname from pg_proc where pronamespace = 'public'::regnamespace
    and proname = any (array['track_report', 'rate_fix', 'staff_report', 'remove_photo', 'get_dashboard', 'get_export']) loop
    execute format('revoke execute on function %s from public, anon, authenticated', f.sig);
    execute format('grant execute on function %s to authenticated', f.sig);
    if f.proname = any (array['track_report', 'rate_fix']) then execute format('grant execute on function %s to anon', f.sig); end if;
  end loop;
end $$;
