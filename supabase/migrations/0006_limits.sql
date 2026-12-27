-- Limits that stop one person from flooding a council, without shutting out honest people who share a mobile connection.

create index if not exists reports_by_address on app.reports (ip_hash, created_at) where ip_hash is not null;

-- Someone signed in has an allowance of their own: 10 an hour. Guests share 10 an hour per address, and 300 a day per council.
-- So when a crowd or a prankster uses up the guests' share, people with an account still get through.
create or replace function app.check_limits(p_council text) returns text language plpgsql set search_path = '' as $$
declare h json := nullif(current_setting('request.headers', true), '')::json; v_user uuid := auth.uid(); v_ip text; v_hash text; n integer;
begin
  v_ip := coalesce(h ->> 'cf-connecting-ip', split_part(h ->> 'x-forwarded-for', ',', 1));
  if v_ip <> '' then select app.hash(salt || v_ip) into v_hash from app.settings; end if;
  if v_user is not null then
    perform pg_advisory_xact_lock(hashtextextended(v_user::text, 2));
    select count(*) into n from app.reports where user_id = v_user and created_at > now() - interval '1 hour';
    if n >= 10 then perform app.fail('too_many'); end if;
    return v_hash;
  end if;
  if v_hash is not null then
    perform pg_advisory_xact_lock(hashtextextended(v_hash, 1));
    select count(*) into n from app.reports where ip_hash = v_hash and created_at > now() - interval '1 hour';
    if n >= 10 then perform app.fail('guest_limit'); end if;
  end if;
  select count(*) into n from app.reports r join app.issues i on i.id = r.issue_id where i.council_id = p_council and r.user_id is null and not i.by_staff and r.created_at > now() - interval '1 day';
  if n >= 300 then perform app.fail('guest_limit'); end if;
  return v_hash;
end $$;

-- One name per account on a report. Guests: three a day from one address, enough for a household but not for pretending to be a crowd.
create or replace function public.join_report(p_token text, p_issue uuid) returns json language plpgsql security definer set search_path = '' as $$
declare i app.issues := app.used_token(p_token); v_ip_hash text;
begin
  if i.id is null then
    select * into i from app.issues where id = p_issue and app.active(status) for update;
    if not found then perform app.fail('changed'); end if;
    v_ip_hash := app.check_limits(i.council_id);
    if (auth.uid() is not null and exists (select 1 from app.reports where issue_id = i.id and user_id = auth.uid()))
      or (auth.uid() is null and v_ip_hash is not null and (select count(*) from app.reports where issue_id = i.id and ip_hash = v_ip_hash and created_at > now() - interval '1 day') >= 3)
      then perform app.fail('already'); end if;
    insert into app.reports (issue_id, token_hash, ip_hash, user_id, first) values (i.id, app.hash(p_token), v_ip_hash, auth.uid(), false);
    perform app.log(i, 'joined');
  end if;
  return json_build_object('ref', i.ref, 'category', i.category);
end $$;

revoke execute on all functions in schema app from public, anon, authenticated;
