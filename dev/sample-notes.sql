-- A few invented questions, ideas and thanks, so both sides of that page have something to show. Never used online.
insert into app.notes (council_id, kind, body, token_hash, user_id, created_at, reply, author, done_at) values
  ('cmb', 'question', 'Which day is garden waste collected in Kirulapone?', 'note 1', '00000000-0000-4000-8000-000000000005', now() - interval '3 days', 'Every second Saturday, from 7 am. Please leave it by the gate in an open bag.', '00000000-0000-4000-8000-000000000001', now() - interval '2 days'),
  ('cmb', 'idea', 'A bin beside the bus stop on Lake Road would keep the footpath clean.', 'note 2', '00000000-0000-4000-8000-000000000009', now() - interval '1 day', null, null, null),
  ('cmb', 'thanks', 'The team that fixed the light on our lane came the same evening. Thank you!', 'note 3', null, now() - interval '5 hours', null, null, null),
  ('kan', 'question', 'Is the park by the lake open on public holidays?', 'note 4', null, now() - interval '2 days', null, null, null);
