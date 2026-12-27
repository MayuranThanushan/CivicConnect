-- The account page asks "Is it fixed?" in the list itself, so it needs to know who has already answered.
create or replace function public.my_reports() returns json language plpgsql stable security definer set search_path = '' as $$
declare v_user uuid := app.user_id();
begin
  return (select coalesce(json_agg(x), '[]') from (
    select i.ref, i.category, i.council_id as council, i.status, i.priority, i.created_at, i.due_at, app.active(i.status) and i.due_at < now() as overdue,
      case when bool_or(r.first) or i.accepted then i.place else '' end as place, coalesce(bool_or(r.said_fixed), false) as answered,
      bool_or(r.first) and coalesce((select m.author is not null from app.messages m where m.issue_id = i.id and not m.internal order by m.id desc limit 1), false) as reply
    from app.reports r join app.issues i on i.id = r.issue_id where r.user_id = v_user group by i.id order by i.created_at desc limit 200) x);
end $$;
