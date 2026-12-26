-- One old, late job, so the browser tests can see late work without waiting for days.
insert into app.issues (council_id, ref, category, lat, lng, place, description, status, team_id, due_at, created_at)
values ('colombo', 'WEL-900', 'dumped', 6.8900, 79.8740, 'Old late job', '', 'in_progress', 2, now() - interval '9 days', now() - interval '14 days');
insert into app.reports (council_id, issue_id, token_hash) select council_id, id, 'sample' from app.issues where ref = 'WEL-900';
insert into app.events (council_id, issue_id, kind, note, at) select council_id, id, k, n, now() - interval '12 days' from app.issues,
  (values ('submitted', null), ('assigned', 'Team B'), ('blocked', 'disposal_closed')) v (k, n) where ref = 'WEL-900';
