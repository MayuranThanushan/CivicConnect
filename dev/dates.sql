-- Some made-up reports were fixed before they were filed. Moves the fix to after the filing, in the list and in the history.
alter table app.events disable trigger keep_log;
with wrong as (select id, created_at as c, now() - created_at as age from app.issues where fixed_at < created_at),
  dates as (update app.issues i set fixed_at = w.c + w.age * 0.6, closed_at = case when i.closed_at is not null then w.c + w.age * 0.8 end from wrong w where i.id = w.id returning i.id, i.fixed_at, i.closed_at)
update app.events e set at = case when e.kind = 'fix_submitted' then d.fixed_at else coalesce(d.closed_at, e.at) end from dates d where e.issue_id = d.id and e.kind in ('fix_submitted', 'confirmed', 'auto_closed');
alter table app.events enable trigger keep_log;
