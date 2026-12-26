# Putting CivicConnect online for free

These steps have not been tried on a live account yet. The app has only been tested against the local stand-in. Do section 3 fully before inviting anyone.

## 1. Database (Supabase)

1. Create a free account and project at supabase.com. Choose the closest region offered, such as Singapore or Mumbai. Keep the database password somewhere safe.
2. Run `npm run setup-sql`. Open **SQL Editor**, paste all of `private/setup.sql` and run it once. If it reports an error, nothing was changed.
3. Under **Authentication**, turn off new sign-ups, and check that authenticator-app (TOTP) two-step sign-in is on.
4. Under **Authentication > Users**, add each person with their own strong password and copy the user ID. Start with yourself.
5. In the SQL Editor, give each person a role:

   ```sql
   insert into app.staff (user_id, council_id, name, role, team_id)
   values ('PASTE-USER-ID', 'colombo', 'Full name', 'officer', null);
   ```

   Roles: `officer`, `manager` (head of department) or `field`. A field worker needs `team_id` 1 or 2; the others use `null`. Use each name only once.
6. In the API settings, copy the **project URL** and the **publishable (or anon) key**. Never use the secret or service_role key in this app.

**Two-step sign-in.** At first sign-in each person scans a code with a free authenticator app. Until they do, anyone with their password could set it up instead, so do this together, in person. If someone loses their phone, check who they are, then remove their authenticator in Supabase. They set it up again at the next sign-in.

**When someone leaves:** `update app.staff set active = false where name = 'Full name';` This works at once and keeps their history.

## 2. Website (Cloudflare)

1. Create a file named `.env.production.local` in the project folder. It is ignored by git. The contact address is shown publicly in the privacy notice, so use one made for this project.

   ```
   VITE_SUPABASE_URL=https://YOUR-PROJECT.supabase.co
   VITE_SUPABASE_KEY=YOUR-PUBLISHABLE-KEY
   VITE_CONTACT_EMAIL=YOUR-PROJECT-ADDRESS
   ```
2. Run `npm run check`, then `npm run build`.
3. Create a free Cloudflare account. In **Workers & Pages**, create a project by uploading files, and choose the `dist` folder.

## 3. Check the live site

- [ ] Send a report from a phone, then assign, start and fix it as staff, then confirm and rate it
- [ ] Open a private window: `#/staff` must ask for a password and then a code
- [ ] Add a phone report as staff, and open its private link on another phone
- [ ] Download the spreadsheet from Results
- [ ] Open `#/privacy` and check the contact address
- [ ] In the SQL Editor run `select ip_hash is not null from app.reports where not exists (select 1 from app.issues i where i.id = issue_id and i.by_staff);`. It should say `true`. If not, the limit of 10 reports an hour per address is not working. Only the limit of 300 a day for the whole trial is.
- [ ] Run `select jobname, active from cron.job;`. It should list `civicconnect-clock` and `civicconnect-tidy` as active
- [ ] In the API settings, confirm that only the `public` schema is exposed, never `app`
- [ ] Make a backup and restore it into a second free project (section 4)

**Clear the practice reports before launch.** This deletes every report, so use it only before the first real one:

```sql
truncate app.events, app.photos, app.reports, app.issues;
```

## 4. Backups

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

1. Do steps 1 to 3 of section 1 in a new project and point `DATABASE_URL` at it.
2. Run `npm run restore -- backups/FILE`. It refuses a database that already holds reports.
3. Sign-in accounts are not in the backup. Add each person again, then link each new ID: `update app.staff set user_id = 'NEW-USER-ID' where name = 'Full name';` Their history follows.
4. Erase anything that expired since the backup: `select app.tidy();`
5. Point the website at the new project and build it again.

## 5. Removing one person's report

Someone may ask for their report to be deleted. Ask for the reference and private link, agree it with the council, then run:

```sql
with j as (select id from app.issues where ref = 'WEL-123'),
  p as (delete from app.photos where issue_id in (select id from j))
update app.issues set place = '', description = '', lat = round(lat::numeric, 2), lng = round(lng::numeric, 2), erased_at = now() where id in (select id from j);
```

The count and dates stay; the photo, words and exact place go. Older backups still hold them until deleted.

## Still open before real residents use it

- **Outside security test.** Our own tests are not a substitute
- **Lawyer's review** of `docs/pilot/AGREEMENT.md` and the privacy notice, including data kept outside Sri Lanka
- **Native speakers** checking the Sinhala and Tamil
- **Council's decisions:** area, deadlines, team names, public holidays

Known limits: late work shows only inside the app, so nobody is messaged automatically. The map uses OpenStreetMap's shared service, which suits light use only. The free project sleeps after a week without use.
