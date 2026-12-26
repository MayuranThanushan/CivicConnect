-- About 170 more invented complaints from the last 12 weeks, spread over the country, so maps and charts have something to show. Never used online.
do $$
declare n integer; c app.categories; k app.councils; v_age numeric; v_status text; v_at timestamptz; v_fixed timestamptz; v_due timestamptz; v_id uuid; v_worker uuid; v_pr text;
  streets constant text[] := array['Station Road', 'Temple Road', 'Main Street', 'Hospital Road', 'School Lane', 'Lake View Road', 'Old Post Office Road', 'Market Road', 'Beach Road', 'Church Street'];
  busy constant text[] := array['cmb', 'cmb', 'cmb', 'kan', 'kan', 'gal', 'jaf', 'neg', 'kur', 'mor', 'dml', 'anu', 'bat', 'mat', 'nel', 'tri'];
begin
  perform setseed(0.42);
  for n in 1..170 loop
    select * into c from app.categories order by md5(n || code) limit 1;
    select * into k from app.councils where id = case when n % 10 < 7 then busy[1 + n % 16] else (select id from app.councils order by md5(n || id) limit 1) end;
    v_age := 1 + random() * 82; v_at := now() - v_age * interval '1 day';
    v_status := case when v_age > 14 then (array['closed', 'closed', 'closed', 'closed', 'unconfirmed', 'closed', 'closed', 'in_progress'])[1 + floor(random() * 8)::int]
      when k.id = 'cmb' then (array['in_progress', 'assigned', 'closed', 'fix_submitted', 'closed'])[1 + floor(random() * 5)::int]
      else (array['submitted', 'assigned', 'in_progress', 'fix_submitted', 'closed', 'closed', 'assigned'])[1 + floor(random() * 7)::int] end;
    v_pr := (array[c.priority, c.priority, c.priority, 'high', 'low'])[1 + floor(random() * 5)::int];
    -- Long-running work was given more time, so that only a few are late.
    v_due := case when v_status in ('in_progress', 'assigned', 'submitted') and random() < 0.85 then app.due(c.code, v_pr, now() - interval '1 day') else app.due(c.code, v_pr, v_at) end;
    v_fixed := case when v_status in ('closed', 'unconfirmed', 'fix_submitted') then least(v_at + (0.5 + random() * c.fix_days * 1.3) * interval '1 day', now() - random() * interval '6 days') end;
    v_worker := (select user_id from app.staff where council_id = k.id and role = 'field' and department = c.department and v_status <> 'submitted');
    insert into app.issues (council_id, ref, category, department, priority, lat, lng, place, description, status, accepted, assignee, created_at, due_at, fixed_at, closed_at)
    values (k.id, k.ref_prefix || '-' || (100 + n), c.code, c.department, v_pr, k.lat + (random() - 0.5) * 0.03, k.lng + case when k.kind = 'desk' then 0 else (random() - 0.35) * 0.03 end, streets[1 + n % 10], '', v_status, v_status <> 'submitted', v_worker,
      v_at, v_due, v_fixed, case when v_status in ('closed', 'unconfirmed') then least(v_fixed + interval '1 day', now()) end) returning id into v_id;
    insert into app.reports (issue_id, token_hash, rating, said_fixed, created_at) values (v_id, 'more ' || n, case when v_status = 'closed' and random() < 0.6 then 3 + floor(random() * 3)::int end, v_status = 'closed', v_at);
    insert into app.events (issue_id, kind, note, actor, at)
    select v_id, x, y, a, t from (values ('submitted', null, null::uuid, v_at, 0), ('assigned', c.department, null, v_at + interval '4 hours', 1), ('started', null, v_worker, v_at + interval '8 hours', 2),
      ('fix_submitted', 'no_camera', v_worker, v_fixed, 3), (case when v_status = 'unconfirmed' then 'auto_closed' else 'confirmed' end, null, null, least(v_fixed + interval '1 day', now()), 4)) v (x, y, a, t, step)
    where step <= case v_status when 'submitted' then 0 when 'assigned' then 1 when 'in_progress' then 2 when 'fix_submitted' then 3 else 4 end order by step;
  end loop;
  insert into app.notices (council_id, kind, title, body, ends_on, author) values
    (null, 'info', 'Dengue prevention week', 'Please empty anything that holds water around your home, and report places you cannot reach.', current_date + 14, '00000000-0000-4000-8000-000000000007'),
    ('cmb', 'works', 'Drain cleaning on Lake Road', 'One lane is closed from 8 pm to 5 am while the drains are cleared.', current_date + 6, '00000000-0000-4000-8000-000000000006'),
    ('gal', 'warning', 'Harbour road flooded after rain', 'Use the upper road until the water goes down. Teams are pumping it out.', current_date + 2, '00000000-0000-4000-8000-000000000007');
end $$;
