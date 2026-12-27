-- More kinds of problems, questions and thanks to a council, live activity, fuller results, and a check on what people write.

------------------------------------------------------------ More problems

-- A new database gets these from places.sql. This is for one that is already in use.
insert into app.categories (code, department, sort, fix_days, priority)
select * from (values ('road_sign', 'roads', 15, 7, 'normal'), ('manhole', 'roads', 16, 2, 'urgent'), ('water_leak', 'roads', 17, 3, 'high'), ('vehicle', 'roads', 18, 10, 'low'), ('bus_stop', 'roads', 19, 10, 'normal'),
  ('bins', 'waste', 20, 3, 'normal'), ('burning', 'health', 21, 2, 'high'), ('sewage', 'health', 22, 2, 'urgent'), ('food', 'health', 23, 3, 'high'), ('market', 'health', 24, 4, 'normal'), ('land', 'health', 25, 10, 'normal'),
  ('noise', 'health', 26, 5, 'normal'), ('posters', 'planning', 27, 7, 'low'), ('cemetery', 'parks', 28, 10, 'normal')) v (code, department, sort, fix_days, priority)
where exists (select 1 from app.categories where code = 'other') on conflict (code) do nothing;

------------------------------------------------------------ What people may write

-- Web addresses and anything that looks like page code.
create or replace function app.has_link(p text) returns boolean language sql immutable set search_path = '' as
  $$ select coalesce(p, '') ~* 'https?:|www\.|[a-z0-9]\.(com|net|org|lk|info|xyz|ru|cn)\M|<\s*[/!a-z]|javascript:' $$;
-- A phone number or email address. The place is shown to neighbours, so neither belongs there.
create function app.has_contact(p text) returns boolean language sql immutable set search_path = '' as
  $$ select coalesce(p, '') ~ '(\+94|\m0)([ -]?[0-9]){9}(?![0-9])|\S@\S+\.\S' $$;
-- The same letter over and over is not an answer.
create function app.mashed(p text) returns boolean language sql immutable set search_path = '' as $$
  select app.letters(p) >= 3 and (select count(distinct c) from regexp_split_to_table(lower(regexp_replace(p, '[0-9[:space:][:punct:]]', '', 'g')), '') c) < 2 $$;
-- Bad language in the three languages, also when it is spelled out, stretched or written with signs. src/check.ts holds the same lists, and a test compares them.
create function app.rude(p text) returns boolean language plpgsql immutable set search_path = '' as $$
declare t text := translate(lower(coalesce(p, '')), '013457@$*' || chr(8203) || chr(8204) || chr(8205) || chr(65279), 'oieastas'); w text[];
  starts constant text := '^(fuck|motherfuck|fck|fuk|bullshit|shit|asshole|arsehole|bitch|bastard|whore|cunt|faggot|nigger|dickhead|huththa|huththi|huththo|ponnaya|pakaya|hukana|pundai|thevidiya|thevadiya)';
  whole constant text[] := array['slut', 'sluts', 'pussy', 'wanker', 'nigga', 'porn', 'porno', 'penis', 'blowjob', 'hutta', 'hutti', 'hutto', 'pakayo', 'ponnayo', 'wesi', 'vesi', 'wesige', 'vesige', 'hukapan', 'keriya', 'punda', 'oththa', 'ommala', 'koothi', 'lavada',
    'හුත්ත', 'හුත්තා', 'හුත්තෝ', 'හුත්තො', 'හුත්ති', 'හුත්තිගේ', 'හුකන', 'හුකන්න', 'හුකපන්', 'පකයා', 'පකයෝ', 'පොන්නයා', 'පොන්නයෝ', 'වේසි', 'වේසිගේ', 'වේසාවි', 'කැරියා', 'කැරියෝ', 'புண்டை', 'புண்ட', 'தேவடியா', 'தேவிடியா', 'ஓத்தா', 'ஒத்தா', 'கூதி', 'ஓம்மால', 'லவடா'];
begin
  t := regexp_replace(t, '(.)\1{2,}', '\1', 'g');
  -- The signs are written out: [:punct:] would also cut Sinhala and Tamil words at their vowels.
  w := regexp_split_to_array(t, '[\s0-9!-/:-@\[\\\]^_`{-~–—…“”‘’]+');
  return w && whole or exists (select 1 from unnest(w) x where x ~ starts)
    or coalesce((select string_agg(x, '' order by n) from unnest(w) with ordinality u (x, n) where length(x) = 1), '') ~ 'fuck|shit|cunt|bitch|porn';
end $$;
-- For words that a person reads: polite, and no links or code.
create function app.polite(p text) returns void language plpgsql set search_path = '' as $$
begin
  if app.rude(p) then perform app.fail('rude'); end if;
end $$;

create or replace function app.new_issue(p_council text, p_category text, p_lat double precision, p_lng double precision, p_place text, p_description text, p_photo text, p_by_staff boolean)
returns app.issues language plpgsql set search_path = '' as $$
begin
  perform app.polite(p_place); perform app.polite(p_description);
  if app.letters(p_place) < 3 or app.mashed(p_place) or app.has_link(p_place) or app.has_contact(p_place) or app.mashed(p_description) or app.has_link(p_description)
    or (p_category = 'other' and app.letters(p_description) < 10) then perform app.fail('bad_input'); end if;
  return app.add_issue(p_council, p_category, p_lat, p_lng, p_place, p_description, p_photo, p_by_staff);
end $$;

create or replace function public.save_account(p_name text, p_phone text) returns void language plpgsql security definer set search_path = '' as $$
declare v_user uuid := app.user_id(); v_phone text := app.phone(p_phone);
begin
  perform app.polite(p_name);
  if app.letters(p_name) < 2 or length(trim(p_name)) > 80 or p_name ~ '[0-9]' or app.has_link(p_name) then perform app.fail('bad_input'); end if;
  insert into app.citizens values (v_user, trim(p_name), v_phone) on conflict (user_id) do update set name = excluded.name, phone = excluded.phone;
end $$;
-- The name given when signing up goes straight to the sign-in service, so it is checked when it is read.
create or replace function app.citizen_name(p_user uuid) returns text language sql stable set search_path = '' as $$
  select coalesce((select name from app.citizens where user_id = p_user), (select case when app.rude(n) or app.has_link(n) then '' else left(trim(n), 80) end from (select raw_user_meta_data ->> 'name' as n from auth.users where id = p_user) x)) $$;

create or replace function public.send_message(p_token text, p_body text) returns void language plpgsql security definer set search_path = '' as $$
declare r app.reports := app.my_report(p_token);
begin
  perform app.polite(p_body);
  if length(trim(coalesce(p_body, ''))) not between 1 and 1000 or app.has_link(p_body) then perform app.fail('bad_input'); end if;
  if not r.first or not exists (select 1 from app.issues where id = r.issue_id and (app.active(status) or status = 'fix_submitted')) then perform app.fail('changed'); end if;
  if (select count(*) from app.messages where issue_id = r.issue_id and author is null and at > now() - interval '1 day') >= 10 then perform app.fail('too_many'); end if;
  insert into app.messages (issue_id, body) values (r.issue_id, trim(p_body));
end $$;
create or replace function public.staff_message(p_id uuid, p_body text, p_internal boolean) returns void language plpgsql security definer set search_path = '' as $$
declare me app.staff := app.me(); i app.issues := app.staff_issue(me, p_id);
begin
  perform app.polite(p_body);
  if p_internal is null or length(trim(coalesce(p_body, ''))) not between 1 and 1000 then perform app.fail('bad_input'); end if;
  if me.role = 'field' and not p_internal then perform app.fail('not_allowed'); end if;
  if i.erased_at is not null then perform app.fail('changed'); end if;
  insert into app.messages (issue_id, author, internal, body) values (i.id, me.user_id, p_internal, trim(p_body));
end $$;

-- As before, and now someone whose reports keep being refused as unsuitable has to wait: 3 in 30 days for an account, 2 in a day for a guest's address.
create function app.refused(r app.reports) returns boolean language sql stable set search_path = '' as $$
  select r.first and exists (select 1 from app.events e where e.issue_id = r.issue_id and e.kind = 'rejected' and e.note = 'unsuitable') $$;
create or replace function app.check_limits(p_council text) returns text language plpgsql set search_path = '' as $$
declare h json := nullif(current_setting('request.headers', true), '')::json; v_user uuid := auth.uid(); v_ip text; v_hash text; n integer;
begin
  v_ip := coalesce(h ->> 'cf-connecting-ip', split_part(h ->> 'x-forwarded-for', ',', 1));
  if v_ip <> '' then select app.hash(salt || v_ip) into v_hash from app.settings; end if;
  if v_user is not null then
    perform pg_advisory_xact_lock(hashtextextended(v_user::text, 2));
    if (select count(*) from app.reports r where r.user_id = v_user and r.created_at > now() - interval '30 days' and app.refused(r)) >= 3 then perform app.fail('paused'); end if;
    select count(*) into n from app.reports where user_id = v_user and created_at > now() - interval '1 hour';
    if n >= 10 then perform app.fail('too_many'); end if;
    return v_hash;
  end if;
  if v_hash is not null then
    perform pg_advisory_xact_lock(hashtextextended(v_hash, 1));
    if (select count(*) from app.reports r where r.ip_hash = v_hash and r.created_at > now() - interval '1 day' and app.refused(r)) >= 2 then perform app.fail('paused'); end if;
    select count(*) into n from app.reports where ip_hash = v_hash and created_at > now() - interval '1 hour';
    if n >= 10 then perform app.fail('guest_limit'); end if;
  end if;
  select count(*) into n from app.reports r join app.issues i on i.id = r.issue_id where i.council_id = p_council and r.user_id is null and not i.by_staff and r.created_at > now() - interval '1 day';
  if n >= 300 then perform app.fail('guest_limit'); end if;
  return v_hash;
end $$;

------------------------------------------------------------ Taking something back

-- Only the first reporter, and only while nobody has acted on it or joined it.
create function public.withdraw_report(p_token text) returns void language plpgsql security definer set search_path = '' as $$
declare r app.reports := app.my_report(p_token); i app.issues;
begin
  select * into i from app.issues where id = r.issue_id;
  if not r.first or i.status <> 'submitted' or app.people(i.id) > 1 then perform app.fail('changed'); end if;
  update app.issues set status = 'rejected', closed_at = now() where id = i.id;
  perform app.log(i, 'rejected', 'withdrawn');
end $$;

------------------------------------------------------------ Questions, ideas and thanks

create table app.notes (
  id uuid primary key default gen_random_uuid(), council_id text not null references app.councils, kind text not null check (kind in ('question', 'idea', 'thanks')), body text not null,
  token_hash text not null unique, user_id uuid, ip_hash text, created_at timestamptz not null default now(),
  reply text, author uuid references app.staff on update cascade, done_at timestamptz);
create index on app.notes (council_id, done_at, created_at);
create index on app.notes (user_id);
alter table app.notes enable row level security;

create function app.note_json(n app.notes) returns json language sql stable set search_path = '' as $$
  select json_build_object('id', n.id, 'kind', n.kind, 'council', n.council_id, 'body', n.body, 'created_at', n.created_at, 'reply', n.reply, 'done_at', n.done_at) $$;

create function public.send_note(p_token text, p_council text, p_kind text, p_body text) returns void language plpgsql security definer set search_path = '' as $$
declare h json := nullif(current_setting('request.headers', true), '')::json; v_ip text; v_hash text; n integer;
begin
  if p_token is null or p_token !~ '^[A-Za-z0-9_-]{43}$' or coalesce(p_kind, '') not in ('question', 'idea', 'thanks') or not exists (select 1 from app.councils where id = p_council) then perform app.fail('bad_input'); end if;
  perform app.polite(p_body);
  if app.letters(p_body) < 10 or length(trim(p_body)) > 1000 or app.mashed(p_body) or app.has_link(p_body) then perform app.fail('bad_input'); end if;
  perform pg_advisory_xact_lock(hashtextextended(app.hash(p_token), 0));
  -- Sending again after a lost answer makes one note.
  if exists (select 1 from app.notes where token_hash = app.hash(p_token)) then return; end if;
  v_ip := coalesce(h ->> 'cf-connecting-ip', split_part(h ->> 'x-forwarded-for', ',', 1));
  if v_ip <> '' then select app.hash(salt || v_ip) into v_hash from app.settings; end if;
  perform pg_advisory_xact_lock(hashtextextended(coalesce(auth.uid()::text, v_hash, ''), 3));
  select count(*) into n from app.notes where created_at > now() - interval '1 day' and case when auth.uid() is not null then user_id = auth.uid() else user_id is null and ip_hash = v_hash end;
  if n >= 5 then perform app.fail('too_many_notes'); end if;
  if auth.uid() is null and (select count(*) from app.notes where council_id = p_council and user_id is null and created_at > now() - interval '1 day') >= 200 then perform app.fail('guest_limit'); end if;
  insert into app.notes (council_id, kind, body, token_hash, user_id, ip_hash) values (p_council, p_kind, trim(p_body), app.hash(p_token), auth.uid(), v_hash);
end $$;

-- With private links kept on this phone, and with the account when signed in.
create function public.my_notes(p_tokens text[] default '{}') returns json language plpgsql stable security definer set search_path = '' as $$
begin
  if cardinality(p_tokens) > 50 then perform app.fail('bad_input'); end if;
  return (select coalesce(json_agg(app.note_json(n) order by n.created_at desc), '[]') from (select * from app.notes n where n.user_id = auth.uid() or n.token_hash in (select app.hash(t) from unnest(p_tokens) t) order by created_at desc limit 50) n);
end $$;

create function app.sees_note(p_me app.staff, n app.notes) returns boolean language sql stable set search_path = '' as $$ select p_me.role <> 'field' and (p_me.council_id is null or n.council_id = p_me.council_id) $$;
create function public.list_notes(p_done boolean default false) returns json language plpgsql stable security definer set search_path = '' as $$
declare me app.staff := app.lead();
begin
  return json_build_object('waiting', (select count(*) from app.notes n where app.sees_note(me, n) and n.done_at is null),
    'rows', (select coalesce(json_agg(x), '[]') from (select n.id, n.kind, n.council_id as council, n.body, n.created_at, n.reply, n.done_at, app.citizen_name(n.user_id) as name, s.name as author
      from app.notes n left join app.staff s on s.user_id = n.author where app.sees_note(me, n) and (n.done_at is not null) = p_done order by case when p_done then n.done_at end desc, n.created_at limit 100) x));
end $$;
-- With a reply it is answered. Without one it is only put away, which is enough for a thank you.
create function public.answer_note(p_id uuid, p_reply text default null) returns void language plpgsql security definer set search_path = '' as $$
declare me app.staff := app.lead(); v_reply text := nullif(trim(coalesce(p_reply, '')), '');
begin
  perform app.polite(v_reply);
  if length(v_reply) > 1000 then perform app.fail('bad_input'); end if;
  update app.notes n set reply = v_reply, author = me.user_id, done_at = now() where n.id = p_id and app.sees_note(me, n) and n.done_at is null;
  if not found then perform app.fail('changed'); end if;
end $$;

create or replace function public.claim_reports(p_tokens text[]) returns integer language plpgsql security definer set search_path = '' as $$
declare v_user uuid := app.user_id(); n integer;
begin
  if cardinality(p_tokens) > 50 then perform app.fail('bad_input'); end if;
  update app.notes set user_id = v_user where user_id is null and token_hash in (select app.hash(t) from unnest(p_tokens) t);
  update app.reports set user_id = v_user where user_id is null and token_hash in (select app.hash(t) from unnest(p_tokens) t);
  get diagnostics n = row_count;
  return n;
end $$;

create or replace function app.tidy() returns void language plpgsql set search_path = '' as $$
declare old uuid[];
begin
  update app.reports set ip_hash = null where ip_hash is not null and created_at < now() - interval '1 day';
  update app.notes set ip_hash = null where ip_hash is not null and created_at < now() - interval '1 day';
  delete from app.notes n using app.settings s where n.created_at < now() - make_interval(months => s.keep_months);
  select array_agg(i.id) into old from app.issues i, app.settings s where i.erased_at is null and i.closed_at < now() - make_interval(months => s.keep_months);
  delete from app.photos where issue_id = any (old);
  delete from app.messages where issue_id = any (old);
  -- A new random value ends the private link for good.
  update app.reports set user_id = null, token_hash = app.hash(gen_random_uuid()::text || gen_random_uuid()::text) where issue_id = any (old);
  update app.issues set place = '', description = '', lat = round(lat::numeric, 2), lng = round(lng::numeric, 2), erased_at = now() where id = any (old);
end $$;

-- A person can delete their own account. Reports stay for the council to finish, with no name or phone number.
create function public.delete_account() returns void language plpgsql security definer set search_path = '' as $$
declare v_user uuid := app.user_id();
begin
  if exists (select 1 from app.staff where user_id = v_user) then perform app.fail('not_allowed'); end if;
  update app.reports set user_id = null where user_id = v_user;
  delete from app.notes where user_id = v_user;
  delete from app.citizens where user_id = v_user;
  delete from app.alerts_read where user_id = v_user;
  delete from auth.users where id = v_user;
end $$;

------------------------------------------------------------ Live, for everyone

-- What the teams did last. The kind of problem, council and time only, for accepted reports.
create function public.public_activity() returns json language sql stable security definer set search_path = '' as $$
  select json_build_object('working', (select count(*) from app.issues where status = 'in_progress'), 'fixed', (select count(*) from app.issues where fixed_at > now() - interval '7 days'),
    'happy', (select count(*) from app.reports r join app.issues i on i.id = r.issue_id where r.rating >= 4 and i.closed_at > now() - interval '30 days') + (select count(*) from app.notes where kind = 'thanks' and created_at > now() - interval '30 days'),
    'rows', (select coalesce(json_agg(y), '[]') from (select * from (select distinct on (i.id) i.ref, i.category, i.council_id as council, e.kind, e.at from app.events e join app.issues i on i.id = e.issue_id
        where i.accepted and i.erased_at is null and i.status <> 'rejected' and e.at between now() - interval '60 days' and now() and e.kind in ('assigned', 'started', 'fix_submitted', 'confirmed', 'auto_confirmed', 'reopened')
        order by i.id, e.at desc, e.id desc) x order by at desc limit 7) y)) $$;

-- As before, plus the steps so far. Never a word, street or photo.
create or replace function public.check_ref(p_ref text) returns json language plpgsql stable security definer set search_path = '' as $$
declare r json;
begin
  select json_build_object('ref', ref, 'category', category, 'council', council_id, 'department', department, 'status', status, 'priority', priority, 'created_at', created_at, 'due_at', due_at, 'people', app.people(id),
    'updated_at', (select max(at) from app.events where issue_id = i.id),
    'events', (select json_agg(json_build_object('kind', kind, 'note', note, 'at', at) order by id) from app.events where issue_id = i.id and kind not in ('photo_added', 'photo_removed', 'joined')))
    into r from app.issues i where ref = upper(trim(p_ref));
  if r is null then perform app.fail('not_found'); end if;
  return r;
end $$;

-- The same counts as before for the country or a district, now also for one council, with each department's work and what was finished last.
drop function public.public_overview(text);
create function public.public_overview(p_district text default null, p_council text default null) returns json language sql stable security definer set search_path = '' as $$
  with every as (select i.*, c.district, app.active(i.status) as is_open, extract(epoch from i.fixed_at - i.created_at) / 86400 as took, i.fixed_at <= i.due_at and i.reopened_count = 0 as good
    from app.issues i join app.councils c on c.id = i.council_id
    where i.status <> 'rejected' and i.created_at > now() - interval '12 months' and (p_district is null or c.district = p_district) and (p_council is null or i.council_id = p_council))
  select json_build_object('received', count(*), 'open', count(*) filter (where is_open), 'fixed', count(fixed_at), 'late', count(*) filter (where is_open and due_at < now()), 'working', count(*) filter (where status = 'in_progress'),
    'on_time', count(*) filter (where good), 'days', round(avg(took)::numeric, 1),
    'rating', (select round(avg(r.rating), 1) from app.reports r join every e on e.id = r.issue_id), 'rated', (select count(r.rating) from app.reports r join every e on e.id = r.issue_id),
    'weeks', app.weekly(array_agg(id)),
    'districts', (select coalesce(json_agg(x), '[]') from (select district as id, count(*) as received, count(*) filter (where is_open) as open, count(fixed_at) as fixed from every group by 1 order by 2 desc, 1) x),
    'councils', (select coalesce(json_agg(x), '[]') from (select council_id as id, count(*) as received, count(*) filter (where is_open) as open, count(fixed_at) as fixed, round(avg(took)::numeric, 1) as days from every group by 1 order by 2 desc, 1) x),
    'departments', (select coalesce(json_agg(x), '[]') from (select department as id, count(*) as received, count(fixed_at) as fixed, count(*) filter (where status = 'in_progress') as working, round(avg(took)::numeric, 1) as days from every group by 1 order by 2 desc, 1) x),
    'categories', (select coalesce(json_agg(x), '[]') from (select category as id, count(*) as received, count(fixed_at) as fixed from every group by 1 order by 2 desc, 1) x),
    'done', (select coalesce(json_agg(x), '[]') from (select e.ref, e.category, e.council_id as council, e.fixed_at, greatest(1, ceil(took))::integer as days, good as on_time, (select max(rating) from app.reports r where r.issue_id = e.id and r.first) as rating
      from every e where fixed_at is not null and accepted and status in ('closed', 'unconfirmed') order by fixed_at desc limit 8) x))
  from every $$;

------------------------------------------------------------ Alerts

-- Now also: answers to questions, news from councils the person has reported to, and new questions for officers.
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
      when not p_staff then array['assigned', 'started', 'blocked', 'fix_submitted', 'rejected', 'overdue', 'priority', 'transferred', 'auto_closed', 'auto_confirmed', 'photo_removed']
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
      and n.author is distinct from v_user and (n.council_id is null or n.council_id in (select council_id from mine)))
  select json_build_object('unread', count(*) filter (where at > coalesce(v_read, '-infinity')),
    'rows', (select coalesce(json_agg(x), '[]') from (select n.*, n.at > coalesce(v_read, '-infinity') as unread from news n order by n.at desc limit 30) x)) into r from news;
  return r;
end $$;

create or replace function public.post_notice(p_council text, p_kind text, p_title text, p_body text, p_ends_on date) returns void language plpgsql security definer set search_path = '' as $$
declare me app.staff := app.boss(); v_today date := (now() at time zone 'Asia/Colombo')::date;
begin
  if me.council_id is not null and p_council is distinct from me.council_id then perform app.fail('not_allowed'); end if;
  perform app.polite(p_title); perform app.polite(p_body);
  if coalesce(p_kind, '') not in ('info', 'works', 'warning') or length(trim(coalesce(p_title, ''))) not between 3 and 100 or length(trim(coalesce(p_body, ''))) not between 3 and 600
    or p_ends_on is null or p_ends_on not between v_today and v_today + 90 or (p_council is not null and not exists (select 1 from app.councils where id = p_council)) then perform app.fail('bad_input'); end if;
  insert into app.notices (council_id, kind, title, body, ends_on, author) values (p_council, p_kind, trim(p_title), trim(p_body), p_ends_on, me.user_id);
end $$;

------------------------------------------------------------ Who may run what

revoke execute on all functions in schema app from public, anon, authenticated;
do $$
declare f record;
  everyone constant text[] := array['public_activity', 'public_overview', 'send_note', 'my_notes', 'withdraw_report'];
  signed_in constant text[] := array['list_notes', 'answer_note', 'delete_account'];
begin
  for f in select oid::regprocedure sig, proname from pg_proc where pronamespace = 'public'::regnamespace and proname = any (everyone || signed_in) loop
    execute format('revoke execute on function %s from public, anon, authenticated', f.sig);
    execute format('grant execute on function %s to authenticated', f.sig);
    if f.proname = any (everyone) then execute format('grant execute on function %s to anon', f.sig); end if;
  end loop;
end $$;
