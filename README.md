# CivicConnect

Residents report garbage, council teams fix it with proof, and residents confirm it. First trial area: Wellawatte, Colombo.

Independent project. Not an official council service.

## Run it on your computer

Needs Node.js 22 or newer. No accounts and no internet service to pay for.

```
npm install
npm run dev
```

Open the address it prints. The staff page is at `#/staff`.

| Practice account | Role |
|---|---|
| officer@example.test | Officer: assigns or declines reports |
| manager@example.test | Manager: same as officer, for the head of department |
| other@example.test | Officer of another council. Use it to try two-step sign-in with an authenticator app |
| field.a@example.test | Field worker, Team A |
| field.b@example.test | Field worker, Team B |

The password for all of them is `local-only`. They exist only on your computer. Your practice reports survive updates: restart `npm run dev` after getting a new version. Local data is kept in `.local-db`; stop the app and delete that folder to start fresh.

## Check it

`npm run check` runs everything together: types, database rules, build, download size and full browser journeys (uses Microsoft Edge).

## Where things are

| Place | What |
|---|---|
| `supabase/migrations/` | All rules: who can do what, and in which order. Run in number order |
| `supabase/schedule.sql` | Hourly check for late and unanswered jobs, and nightly erasing of old details |
| `supabase/pilot.sql` | Trial area, categories, deadlines, teams |
| `src/resident`, `src/staff` | The pages |
| `src/i18n.ts` | Sinhala, Tamil and English wording |
| `dev/` | Local stand-in for Supabase. Never used online |
| `demo/index.html` | Sales demo with invented data |
| `docs/PROJECT_PLAN.md` | Business and product plan |
| `docs/DEPLOY.md` | Putting it online for free, backups and restoring |
| `docs/pilot/` | Pilot agreement draft, staff guide and run book |

## Tools

| Command | What it does |
|---|---|
| `npm run setup-sql` | Joins the database files into one to paste into Supabase |
| `npm run backup` | Saves an encrypted copy of the live database into `backups/` |
| `npm run restore -- backups/FILE` | Puts a copy into a new, empty database |
| `npm run poster -- https://your-site 6.87470,79.86060 "Place"` | Makes a printable QR poster in `posters/`. The position and name are optional |
