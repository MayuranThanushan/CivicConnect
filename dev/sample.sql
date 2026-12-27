-- Invented practice complaints, so the pages have something to show. Never used online.
do $$
declare s record; i app.issues; c app.categories; v_worker uuid; v_officer uuid := '00000000-0000-4000-8000-000000000001'; v_citizen uuid := '00000000-0000-4000-8000-000000000005';
begin
  for s in select * from (values
    ('CMB-900', 'cmb', 'garbage_dumped', 6.8900, 79.8640, 'Canal Road, behind the market', 'Bags left beside the canal for two weeks.', 'in_progress', 14, 'normal', false, null),
    ('CMB-901', 'cmb', 'road_damage', 6.9147, 79.8612, 'Outside the bus halt, Lake Road', 'Deep hole. Motorbikes swerve around it.', 'submitted', 1, 'high', true, null),
    ('CMB-902', 'cmb', 'street_light', 6.9271, 79.8560, 'Market Street, near number 14', 'Three lights in a row are off.', 'assigned', 2, 'normal', true, null),
    ('CMB-903', 'cmb', 'drain_blocked', 6.9012, 79.8590, 'School Lane', 'Water stays on the road after rain.', 'fix_submitted', 5, 'high', true, null),
    ('CMB-904', 'cmb', 'mosquito', 6.9330, 79.8655, 'Empty land behind the flats', 'Tyres and coconut shells full of water.', 'closed', 9, 'high', true, 5),
    ('CMB-905', 'cmb', 'garbage_missed', 6.9080, 79.8700, 'Temple Avenue', '', 'closed', 7, 'normal', false, 4),
    ('CMB-906', 'cmb', 'tree_danger', 6.9195, 79.8720, 'Park Gate', 'A large branch hangs over the footpath.', 'submitted', 0, 'urgent', false, null),
    ('CMB-907', 'cmb', 'park_damage', 6.9160, 79.8630, 'Children''s playground', 'The swing chain is broken.', 'assigned', 3, 'low', false, null),
    ('CMB-908', 'cmb', 'garbage_missed', 6.9210, 79.8580, 'Hill Street', '', 'closed', 12, 'normal', false, null),
    ('KAN-900', 'kan', 'road_damage', 7.2930, 80.6380, 'Station Road', '', 'submitted', 2, 'normal', false, null),
    ('GAL-900', 'gal', 'street_light', 6.0420, 80.2170, 'Harbour side', '', 'submitted', 9, 'normal', false, null),
    ('JAF-900', 'jaf', 'drain_blocked', 9.6640, 80.0180, 'Main Street', '', 'submitted', 1, 'high', false, null),
    ('MOND-900', 'desk_monaragala', 'public_toilet', 6.8720, 81.3490, 'Bus stand', '', 'submitted', 1, 'normal', false, null)
  ) v (ref, council, category, lat, lng, place, words, status, age, priority, mine, rating) loop
    select * into c from app.categories where code = s.category;
    v_worker := case when s.council = 'cmb' and s.status in ('in_progress', 'fix_submitted', 'closed') then
      (select user_id from app.staff where council_id = 'cmb' and role = 'field' and department = c.department) end;
    insert into app.issues (council_id, ref, category, department, priority, lat, lng, place, description, status, accepted, assignee, created_at, due_at, fixed_at, closed_at)
    values (s.council, s.ref, s.category, c.department, s.priority, s.lat, s.lng, s.place, s.words, s.status, s.status <> 'submitted', v_worker, now() - make_interval(days => s.age),
      app.due(s.category, s.priority, now() - make_interval(days => s.age)), case when s.status in ('fix_submitted', 'closed') then now() - make_interval(days => s.age - 2) end,
      case when s.status = 'closed' then now() - make_interval(days => s.age - 3) end) returning * into i;
    insert into app.reports (issue_id, token_hash, user_id, rating, said_fixed, created_at) values (i.id, 'sample ' || s.ref, case when s.mine then v_citizen end, s.rating, s.status = 'closed', i.created_at);
    insert into app.events (issue_id, kind, note, actor, at)
    select i.id, k, n, a, i.created_at + d from (values ('submitted', null, null::uuid, interval '0', 0), ('assigned', c.department, v_officer, interval '5 hours', 1), ('started', null, v_worker, interval '1 day', 2),
      ('fix_submitted', 'no_camera', v_worker, interval '2 days', 3), ('confirmed', null, null, interval '3 days', 4)) v (k, n, a, d, step)
    where step <= case s.status when 'submitted' then 0 when 'assigned' then 1 when 'in_progress' then 2 when 'fix_submitted' then 3 else 4 end order by step;
    if s.ref = 'CMB-900' then insert into app.events (issue_id, kind, note, actor, at) values (i.id, 'blocked', 'vehicle', v_worker, now() - interval '9 days'); end if;
    if s.ref = 'CMB-902' then insert into app.messages (issue_id, author, body) values (i.id, v_officer, 'Thank you. The electrical team will visit this week.'); end if;
  end loop;
end $$;
