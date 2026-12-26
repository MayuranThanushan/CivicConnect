# Putting CivicConnect online for free

For testing and showing people. **Before a real council pilot,** read "Not yet safe for a live pilot" below.

These steps have not been tried on a live account yet. The app has only been tested against the local stand-in.

## 1. Database (Supabase)

1. Create a free account and project at supabase.com. Choose the closest region offered, such as Singapore or Mumbai. Keep the database password somewhere safe.
2. Open **SQL Editor**. Paste and run each of these once, in this order: `supabase/migrations/0001_core.sql`, `supabase/pilot.sql`, `supabase/migrations/0002_accountability.sql`, `supabase/schedule.sql`. The last one checks for late and unanswered jobs every hour.
3. Under **Authentication**, turn off new sign-ups. (Someone who signs up still cannot see anything, but there is no reason to allow it.)
4. Under **Authentication > Users**, add yourself with a strong password and copy the user ID.
5. In the SQL Editor, make yourself an officer:

   ```sql
   insert into app.staff (user_id, council_id, name, role)
   values ('PASTE-USER-ID', 'colombo', 'Your name', 'officer');
   ```

   For the head of department, use role `manager`. A field worker also needs a team: use role `field` and add `team_id` 1 or 2.
6. In the project's API settings, copy the **project URL** and the **publishable (or anon) key**. Never use the secret or service_role key in this app.

## 2. Website (Cloudflare)

1. Create a file named `.env.production.local` in the project folder. It is ignored by git.

   ```
   VITE_SUPABASE_URL=https://YOUR-PROJECT.supabase.co
   VITE_SUPABASE_KEY=YOUR-PUBLISHABLE-KEY
   ```
2. Run `npm run check`, then `npm run build`.
3. Create a free Cloudflare account. In **Workers & Pages**, create a project by uploading files, and choose the `dist` folder.

## 3. Check the live site

- [ ] Send a report from a phone, then assign, start and fix it as staff, then confirm it
- [ ] Open a private window: `#/staff` must ask for a password
- [ ] In the SQL Editor run `select ip_hash is not null from app.reports;`. It should say `true`. If not, the limit of 10 reports an hour per address is not working. Only the limit of 300 a day for the whole trial is.
- [ ] In the SQL Editor run `select jobname, active from cron.job;`. It should list `civicconnect-clock` as active
- [ ] In the project's API settings, confirm that only the `public` schema is exposed, never `app`

The free project sleeps after a week without use. Open it the day before a meeting.

## Not yet safe for a live pilot

- Late-work alerts appear only inside the app. Nobody is messaged automatically
- No automatic backups on the free plan
- No two-step sign-in for staff
- Sinhala and Tamil not yet checked by native speakers
- Photos and records are not yet deleted after an agreed time, and staff cannot hide an unsuitable photo
- The map uses OpenStreetMap's shared service, which is for light use only
- No outside security test, privacy notice or data agreement
