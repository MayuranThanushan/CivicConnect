# Putting CivicConnect online for free

These steps have not been tried on a live account yet. The app has only been tested against the local stand-in. Do section 4 fully before inviting anyone.

## 1. Database (Supabase)

1. Create a free account and project at supabase.com. Choose the closest region offered, such as Singapore or Mumbai. Keep the database password somewhere safe.
2. Run `npm run setup-sql`. Open **SQL Editor**, paste all of `private/setup.sql` and run it once. If it reports an error, nothing was changed.
3. Under **Authentication**, keep new sign-ups **on**, because citizens make their own accounts. Turn **email confirmation on**, set the minimum password length to 10, and check that authenticator-app (TOTP) two-step sign-in is on.
4. In the API settings, copy the **project URL** and the **publishable (or anon) key**. Never use the secret or service_role key in this app.

**Email.** Supabase's built-in sender only reaches people in your own Supabase team, two emails an hour. That is enough to register yourself as the first administrator, using the email you signed up to Supabase with. Before anyone else registers, connect a free email service under the custom SMTP settings. Guests can still file complaints without it.

## 2. Website (Cloudflare)

1. Create a file named `.env.production.local` in the project folder. It is ignored by git. The contact address is shown publicly in the privacy notice, so use one made for this project.

   ```
   VITE_SUPABASE_URL=https://YOUR-PROJECT.supabase.co
   VITE_SUPABASE_KEY=YOUR-PUBLISHABLE-KEY
   VITE_CONTACT_EMAIL=YOUR-PROJECT-ADDRESS
   ```
2. Create a free Cloudflare account and confirm its email. Under **Workers & Pages**, choose your `workers.dev` name. It becomes part of the public address, so do not use your own email name.
3. Run `npm run check`, then `npm run build`.
4. Run `npx wrangler@4 login` and allow it in the browser. Then run `npx wrangler@4 deploy`. It uploads `dist` as `wrangler.jsonc` describes, and prints the address. After every change, run `npm run build` and `npx wrangler@4 deploy` again.
5. In Supabase, under **Authentication > URL Configuration**, set the **Site URL** to the address Cloudflare gives you, and add it to the allowed redirect addresses. Email links go there.

## 3. The first administrator

1. Register a normal account on your live site and confirm the email.
2. In Supabase, copy your user ID from **Authentication > Users**, then run this in the SQL Editor:

   ```sql
   insert into app.staff (user_id, council_id, name, role)
   values ('PASTE-USER-ID', null, 'Full name', 'admin');
   ```
3. Sign in again and set up two-step sign-in with a free authenticator app.

Add everyone else in the app, under **Staff**. Each person first registers a normal account. Then an administrator or their manager enters their email and picks a role.

Until someone sets up two-step sign-in, anyone with their password could set it up instead, so do this together. If someone loses their phone, check who they are, then remove their authenticator in Supabase. When someone leaves, choose **Turn off** beside their name. This works at once and keeps their history.

## 4. Check the live site

- [ ] Send a complaint from a phone as a guest, then assign, start and fix it as staff, then confirm and rate it
- [ ] Register a citizen account, and reset its password from the email
- [ ] Open a private window: `#/staff` must ask for a password and then a code. A citizen account must be refused
- [ ] Use **Take a call** as staff, and open the private link on another phone
- [ ] Record a voice message on an iPhone and on an Android phone, and listen to it as staff
- [ ] As a manager, enter a collection day under **Notices** and find it under **My street**
- [ ] Download the spreadsheet from the dashboard
- [ ] On a phone, open the site, turn on flight mode and open it again: it must open and say there is no connection
- [ ] Open `#/privacy` and check the contact address
- [ ] In the SQL Editor run `select ip_hash is not null from app.reports where not exists (select 1 from app.issues i where i.id = issue_id and i.by_staff);`. It should say `true`. If not, the limits on guests per address are not working. Only the daily limits are.
- [ ] Run `select jobname, active from cron.job;`. It should list `civicconnect-clock`, `civicconnect-tidy` and `civicconnect-remind` as active
- [ ] In the API settings, confirm that only the `public` schema is exposed, never `app`
- [ ] Make a backup and restore it into a second free project (section 5)

**Clear the practice complaints before launch.** This deletes every complaint, so use it only before the first real one:

```sql
truncate app.notes, app.voices, app.events, app.messages, app.photos, app.reports, app.issues;
```

## Email, text and phone alerts (optional)

Everything is built, and nothing is connected. Each citizen chooses what they want under **My details**. The database lines alerts up in `app.outbox`, and an administrator sees them under **Settings**. Nothing leaves until these steps are done. None of this has been tried with a real service yet.

| Channel | Service | Cost |
|---|---|---|
| Email | Resend. Needs a web domain of your own | Free up to 100 a day when this was written |
| Text | A Sri Lankan gateway such as Notify.lk, with an approved sender name | Paid for each text. Three a day per person at most |
| Phone alert | None. The browser makers deliver them | Free |

1. For phone alerts run `npm run push-keys`, put the `VITE_PUSH_KEY` line it prints into `.env.production.local`, then build and upload the site again.
2. Install the Supabase command line tool. In **Edge Functions > Secrets** set `SITE_URL` (with https://) and `ALERTS_SECRET` (a long random text), and only what you use: `EMAIL_KEY`, `EMAIL_FROM`, `SMS_URL`, `SMS_USER`, `SMS_KEY`, `SMS_SENDER`, `PUSH_KEY` (all of `private/push-key.json`).
3. Run `supabase functions deploy send-alerts --no-verify-jwt`. The function checks `ALERTS_SECRET` itself.
4. Turn on the `pg_net` extension, then run this with your own address and secret, so it runs every five minutes:

   ```sql
   select cron.schedule('civicconnect-alerts', '*/5 * * * *',
     $$select net.http_post('https://YOUR-PROJECT.supabase.co/functions/v1/send-alerts', '{}'::jsonb, '{}'::jsonb, '{"x-alerts-secret": "YOUR-SECRET"}'::jsonb)$$);
   ```
5. Switch on only the channels you connected: `update app.settings set email_on = true, sms_on = false, push_on = true;` Anything older than a day is dropped, so nobody gets old news.
6. Try each one with your own account first. Compare the text gateway's own guide with `supabase/functions/send-alerts/core.ts`: field names, Sinhala and Tamil letters, and whether an error comes back as a failed request.

Before switching texts on, add a check that a phone number belongs to the person who typed it. Today it is only checked for its form.

## 5. Backups

The free plan has none, so make one every working day and before every change.

1. In Supabase, open **Connect** and copy the **Session pooler** address. In the database settings, download the SSL certificate into `private/`.
2. Create a file named `.env.backup`. It is ignored by git.

   ```
   DATABASE_URL=postgresql://...
   DATABASE_CA=private/prod-ca.crt
   BACKUP_PASSWORD=a long password that you also keep somewhere else
   ```
3. Run `npm run backup`. Keep a second copy of the file away from this computer. Without the password, nobody can open it, including you.
4. Delete copies older than 90 days, everywhere. The tool names the ones on this computer. The privacy notice promises this.

**To restore:**

1. Do section 1 in a new project and point `DATABASE_URL` at it.
2. Run `npm run restore -- backups/FILE`. It refuses a database that already holds reports.
3. Sign-in accounts and alert choices are not in the backup. Each staff member registers again, then link the new ID: `update app.staff set user_id = 'NEW-USER-ID' where name = 'Full name';` Their history follows. Citizens also register again. Their old complaints are not linked to the new account, but private links and reference numbers still work.
4. Erase anything that expired since the backup: `select app.tidy();`
5. Point the website at the new project and build it again.

## 6. Removing one person's complaint

Someone may ask for their complaint to be deleted. Check that it is theirs, using the private link or their account. Then run this with the right reference:

```sql
do $$
declare j uuid;
begin
  select id into strict j from app.issues where ref = 'CMB-1234';
  delete from app.photos where issue_id = j;
  delete from app.voices where issue_id = j;
  delete from app.messages where issue_id = j or (internal and body like 'CMB-1234, %');
  update app.reports set user_id = null, token_hash = app.hash(gen_random_uuid()::text || gen_random_uuid()::text) where issue_id = j;
  update app.issues set place = '', description = '', lat = round(lat::numeric, 2), lng = round(lng::numeric, 2), erased_at = now() where id = j;
end $$;
```

The count and dates stay; the photo, words, messages, private link and exact place go. Older backups still hold them until deleted. If the complaint had been joined to another one, the person's link still opens that job, without anything they wrote.

## Before real people use it

- An outside security test. The project's own tests are not a substitute
- A lawyer's check of the privacy notice, including data kept outside Sri Lanka
- Native speakers checking the Sinhala and Tamil
- Each council's agreement to receive complaints this way, with its own deadlines and public holidays

Until then, the front page and the report form (except its map step) say “Preview: councils don’t receive these reports yet.” Once councils do receive them, add `VITE_COUNCILS_READY=yes` to `.env.production.local`, build and deploy again, and the line is gone. It goes for the whole country at once.

Known limits: staff and citizens see updates only inside the app, until email, text or phone alerts are connected. The map and the place search use OpenStreetMap's shared services, which suit light use only. The free project sleeps after a week with little use. Supabase sends an email first, and it can be woken in the dashboard.
