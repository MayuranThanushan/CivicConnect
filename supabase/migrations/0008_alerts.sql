-- Alerts by email, text message and phone notification. The database decides who should hear what and lines it up in app.outbox.
-- supabase/functions/send-alerts sends it. Every channel starts switched off, and nothing leaves until one is switched on in app.settings.
alter table app.settings add email_on boolean not null default false, add sms_on boolean not null default false, add push_on boolean not null default false;

-- What each person chose. Nobody is written to unless they asked for it.
create table app.contact (user_id uuid primary key, email boolean not null default false, sms boolean not null default false, lang text not null default 'en' check (lang in ('en', 'si', 'ta')));
-- One row for each phone or browser. Only the known services of the browser makers: the sender calls these addresses, so nobody may make it call anything else.
create table app.push (
  endpoint text primary key check (length(endpoint) < 1000 and endpoint ~ '^https://(fcm\.googleapis\.com|updates\.push\.services\.mozilla\.com|web\.push\.apple\.com|[a-z0-9-]+\.notify\.windows\.com)/[!-~]+$'),
  user_id uuid not null, created_at timestamptz not null default now());
create index on app.push (user_id);
-- No name, address or words in here, only what happened to which reference.
create table app.outbox (
  id uuid primary key default gen_random_uuid(), user_id uuid not null, channel text not null check (channel in ('email', 'sms', 'push')), kind text not null, ref text not null default '',
  state text not null default 'waiting' check (state in ('waiting', 'sending', 'sent', 'failed')), tries integer not null default 0, problem text, created_at timestamptz not null default now(), taken_at timestamptz);
-- Five replies in a row make one alert, until that one has gone.
create unique index on app.outbox (user_id, channel, kind, ref) where state in ('waiting', 'sending');
create index on app.outbox (state, created_at);
alter table app.contact enable row level security;
alter table app.push enable row level security;
alter table app.outbox enable row level security;

create function app.tell(p_user uuid, p_kind text, p_ref text) returns void language plpgsql set search_path = '' as $$
declare c app.contact;
begin
  if p_user is null then return; end if;
  select * into c from app.contact where user_id = p_user;
  insert into app.outbox (user_id, channel, kind, ref)
    select p_user, x.channel, p_kind, coalesce(p_ref, '') from (values
      ('email', coalesce(c.email, false)),
      -- Texts cost money and interrupt people: only when an answer is needed or the report has ended, and three a day at most.
      ('sms', coalesce(c.sms, false) and p_kind in ('fix_submitted', 'rejected') and (select count(*) from app.outbox o where o.user_id = p_user and o.channel = 'sms' and o.created_at > now() - interval '1 day') < 3),
      ('push', exists (select 1 from app.push where user_id = p_user))) x (channel, wanted) where x.wanted
    on conflict do nothing;
end $$;

create function app.tell_of_event() returns trigger language plpgsql security definer set search_path = '' as $$
declare r record;
begin
  -- An older time means a backup is being restored. That is not news.
  if new.kind in ('assigned', 'fix_submitted', 'rejected', 'transferred') and new.note is distinct from 'withdrawn' and new.at > now() - interval '1 hour' then
    for r in select distinct p.user_id, i.ref from app.reports p join app.issues i on i.id = p.issue_id where p.issue_id = new.issue_id and p.user_id is not null and p.user_id is distinct from new.actor loop
      perform app.tell(r.user_id, new.kind, r.ref);
    end loop;
  end if;
  return null;
end $$;
create trigger tell after insert on app.events for each row execute function app.tell_of_event();

create function app.tell_of_message() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.author is not null and not new.internal and new.at > now() - interval '1 hour' then
    perform app.tell(p.user_id, 'message', i.ref) from app.reports p join app.issues i on i.id = p.issue_id where p.issue_id = new.issue_id and p.first and p.user_id is distinct from new.author;
  end if;
  return null;
end $$;
create trigger tell after insert on app.messages for each row execute function app.tell_of_message();

create function app.tell_of_note() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if old.reply is null and new.reply is not null then perform app.tell(new.user_id, 'note_reply', ''); end if;
  return null;
end $$;
create trigger tell after update of reply on app.notes for each row execute function app.tell_of_note();

------------------------------------------------------------ What a person chooses

create function public.my_channels() returns json language plpgsql stable security definer set search_path = '' as $$
declare v_user uuid := app.user_id(); c app.contact;
begin
  select * into c from app.contact where user_id = v_user;
  return (select json_build_object('email', coalesce(c.email, false), 'sms', coalesce(c.sms, false), 'phone', exists (select 1 from app.citizens where user_id = v_user and phone is not null), 'email_on', email_on, 'sms_on', sms_on) from app.settings);
end $$;
create function public.save_channels(p_email boolean, p_sms boolean, p_lang text) returns void language plpgsql security definer set search_path = '' as $$
declare v_user uuid := app.user_id();
begin
  if p_email is null or p_sms is null or coalesce(p_lang, '') not in ('en', 'si', 'ta') or (p_sms and not exists (select 1 from app.citizens where user_id = v_user and phone is not null)) then perform app.fail('bad_input'); end if;
  insert into app.contact values (v_user, p_email, p_sms, p_lang) on conflict (user_id) do update set email = excluded.email, sms = excluded.sms, lang = excluded.lang;
  -- Saying no also stops what has not gone yet.
  delete from app.outbox where user_id = v_user and state = 'waiting' and ((channel = 'email' and not p_email) or (channel = 'sms' and not p_sms));
end $$;
create function public.save_push(p_endpoint text) returns void language plpgsql security definer set search_path = '' as $$
declare v_user uuid := app.user_id();
begin
  -- A shared phone belongs to whoever signed in last.
  insert into app.push (endpoint, user_id) values (p_endpoint, v_user) on conflict (endpoint) do update set user_id = excluded.user_id, created_at = now();
  delete from app.push where user_id = v_user and endpoint not in (select endpoint from app.push where user_id = v_user order by created_at desc limit 10);
exception when check_violation or not_null_violation then perform app.fail('bad_input');
end $$;

------------------------------------------------------------ The sender. Only the server's own key may run these.

create function public.take_outbox(p_limit integer default 50) returns json language plpgsql security definer set search_path = '' as $$
declare r json;
begin
  update app.outbox set state = 'failed', problem = 'not sent within a day' where state in ('waiting', 'sending') and created_at < now() - interval '1 day';
  update app.outbox set state = 'failed', problem = coalesce(problem, 'no answer') where state = 'sending' and tries >= 4 and taken_at < now() - interval '10 minutes';
  with next as (
    select o.id from app.outbox o, app.settings s where case o.channel when 'email' then s.email_on when 'sms' then s.sms_on else s.push_on end
      and o.tries < 4 and (o.state = 'waiting' or (o.state = 'sending' and o.taken_at < now() - interval '10 minutes'))
    order by o.created_at limit least(greatest(p_limit, 1), 200) for update of o skip locked),
  taken as (update app.outbox o set state = 'sending', tries = o.tries + 1, taken_at = now() from next where o.id = next.id returning o.*)
  select coalesce(json_agg(json_build_object('id', t.id, 'channel', t.channel, 'kind', t.kind, 'ref', t.ref, 'lang', coalesce(c.lang, 'en'), 'to', case t.channel
      when 'email' then array(select u.email::text from auth.users u where u.id = t.user_id and u.email_confirmed_at is not null)
      when 'sms' then array(select z.phone from app.citizens z where z.user_id = t.user_id and z.phone is not null)
      else array(select p.endpoint from app.push p where p.user_id = t.user_id) end) order by t.created_at), '[]') into r
    from taken t left join app.contact c on c.user_id = t.user_id;
  return r;
end $$;
create function public.finish_outbox(p_id uuid, p_problem text default null, p_gone text[] default '{}') returns void language plpgsql security definer set search_path = '' as $$
begin
  delete from app.push where endpoint = any (p_gone);
  update app.outbox set state = case when p_problem is null then 'sent' when tries >= 4 then 'failed' else 'waiting' end, problem = left(p_problem, 200) where id = p_id and state = 'sending';
end $$;

-- For the administrator: is it switched on, and does it work. No names or addresses.
create function public.outbox_state() returns json language plpgsql stable security definer set search_path = '' as $$
declare me app.staff := app.admin();
begin
  return (select json_build_object('email_on', s.email_on, 'sms_on', s.sms_on, 'push_on', s.push_on,
    'waiting', (select count(*) from app.outbox where state in ('waiting', 'sending')), 'sent', (select count(*) from app.outbox where state = 'sent'), 'failed', (select count(*) from app.outbox where state = 'failed'),
    'rows', (select coalesce(json_agg(x), '[]') from (select o.id, o.channel, o.kind, o.ref, o.state, o.problem, o.created_at, coalesce(c.lang, 'en') as lang from app.outbox o left join app.contact c on c.user_id = o.user_id order by o.created_at desc, o.id limit 8) x)) from app.settings s);
end $$;

------------------------------------------------------------ Forgetting

create function app.forget_contact() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  delete from app.contact where user_id = old.id;
  delete from app.push where user_id = old.id;
  delete from app.outbox where user_id = old.id;
  return null;
end $$;
-- However an account ends, by its owner or by an administrator.
create trigger forget_contact after delete on auth.users for each row execute function app.forget_contact();
alter function app.tidy() rename to tidy_reports;
create function app.tidy() returns void language plpgsql set search_path = '' as $$
begin
  perform app.tidy_reports();
  delete from app.outbox where created_at < now() - interval '30 days';
end $$;

------------------------------------------------------------ Who may run what

revoke execute on all functions in schema app from public, anon, authenticated;
do $$
declare f record;
begin
  for f in select oid::regprocedure sig, proname from pg_proc where pronamespace = 'public'::regnamespace and proname in ('my_channels', 'save_channels', 'save_push', 'outbox_state', 'take_outbox', 'finish_outbox') loop
    execute format('revoke execute on function %s from public, anon, authenticated', f.sig);
    if f.proname not in ('take_outbox', 'finish_outbox') then execute format('grant execute on function %s to authenticated', f.sig);
    elsif exists (select 1 from pg_roles where rolname = 'service_role') then execute format('grant execute on function %s to service_role', f.sig); end if;
  end loop;
end $$;
