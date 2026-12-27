-- Invented collection days and a spot that keeps breaking, for practice only.
insert into app.rounds (council_id, area, kind, days, starts) values ('cmb', 'Kirulapone', 'mixed', '{1,4}', '06:30'), ('cmb', 'Kirulapone', 'recycling', '{6}', '08:00'), ('cmb', 'Wellawatte', 'mixed', '{2,5}', '07:00'), ('cmb', 'Borella', 'mixed', '{0,1,2,3,4,5,6}', '06:00'), ('kan', 'Peradeniya Road', 'mixed', '{1,3,5}', '07:30');
insert into app.issues (council_id, ref, category, department, priority, lat, lng, place, description, status, accepted, created_at, due_at, fixed_at, closed_at, reopened_count)
select 'cmb', 'CMB-93' || n, 'water_leak', 'roads', 'high', 6.9052 + n * 0.0002, 79.8745, 'Baseline Road, near the bridge', '', 'closed', true, now() - make_interval(days => n * 40), now() - make_interval(days => n * 40 - 4), now() - make_interval(days => n * 40 - 3), now() - make_interval(days => n * 40 - 4), n % 2
from generate_series(1, 4) n on conflict (ref) do nothing;
insert into app.reports (issue_id, token_hash, created_at) select id, 'sample ' || ref, created_at from app.issues where ref ~ '^CMB-93[1-4]$' and place like 'Baseline Road%' on conflict do nothing;
insert into app.events (issue_id, kind, at) select id, 'submitted', created_at from app.issues where ref ~ '^CMB-93[1-4]$' and place like 'Baseline Road%';
