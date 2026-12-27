-- Stricter checks on what people type. The browser checks the same things first, with a clear message beside each field.

create function app.has_link(p text) returns boolean language sql immutable set search_path = '' as
  $$ select coalesce(p, '') ~* 'https?:|www\.' $$;
-- Letters of any language: whatever is left after digits, spaces and signs.
create function app.letters(p text) returns integer language sql immutable set search_path = '' as
  $$ select length(regexp_replace(coalesce(p, ''), '[0-9[:space:][:punct:]]', '', 'g')) $$;
-- Sri Lankan mobiles and landlines only, kept as 0771234567.
create function app.phone(p text) returns text language plpgsql immutable set search_path = '' as $$
declare v text := regexp_replace(regexp_replace(coalesce(p, ''), '[ ().-]', '', 'g'), '^(\+|00)94', '0');
begin
  if v = '' then return null; end if;
  if v !~ '^0(7[0-9]|[1-689][0-9])[0-9]{7}$' then perform app.fail('bad_input'); end if;
  return v;
end $$;

create or replace function public.save_account(p_name text, p_phone text) returns void language plpgsql security definer set search_path = '' as $$
declare v_user uuid := app.user_id(); v_phone text := app.phone(p_phone);
begin
  if app.letters(p_name) < 2 or length(trim(p_name)) > 80 or p_name ~ '[0-9]' or app.has_link(p_name) then perform app.fail('bad_input'); end if;
  insert into app.citizens values (v_user, trim(p_name), v_phone) on conflict (user_id) do update set name = excluded.name, phone = excluded.phone;
end $$;

-- Every new report passes through here, from a citizen or taken by staff. Restoring a backup does not, so erased reports can come back.
alter function app.new_issue(text, text, double precision, double precision, text, text, text, boolean) rename to add_issue;
create function app.new_issue(p_council text, p_category text, p_lat double precision, p_lng double precision, p_place text, p_description text, p_photo text, p_by_staff boolean)
returns app.issues language plpgsql set search_path = '' as $$
begin
  if app.letters(p_place) < 3 or app.has_link(p_place) or app.has_link(p_description) or (p_category = 'other' and app.letters(p_description) < 10) then perform app.fail('bad_input'); end if;
  return app.add_issue(p_council, p_category, p_lat, p_lng, p_place, p_description, p_photo, p_by_staff);
end $$;

-- The same list as before, now with the date each one is due. Anyone could already see that date by reference number.
create or replace function public.public_issues(p_district text default null, p_category text default null, p_state text default null) returns json language sql stable security definer set search_path = '' as $$
  select coalesce(json_agg(x), '[]') from (
    select i.id, i.ref, i.category, i.council_id as council, i.status, i.priority, i.created_at, i.due_at, i.fixed_at, app.people(i.id) as people, round(i.lat::numeric, 3)::float8 as lat, round(i.lng::numeric, 3)::float8 as lng
    from app.issues i join app.councils c on c.id = i.council_id
    where i.accepted and i.erased_at is null and i.status <> 'rejected' and (p_district is null or c.district = p_district) and (p_category is null or i.category = p_category)
      and (p_state is null or (p_state = 'open') = app.active(i.status))
    order by coalesce(case when p_state = 'fixed' then i.fixed_at end, i.created_at) desc limit 500) x $$;

revoke execute on all functions in schema app from public, anon, authenticated;
