# CivicConnect

A complaint system for Sri Lanka's local councils. Citizens report problems such as potholes, broken street lights, blocked drains and missed garbage. The right council assigns the work, fixes it with a photo as proof, and the citizen confirms it.

This is a personal freelance project. It is not an official government service.

## What it does

**Citizens** (Sinhala, Tamil or English)
- Report any of 28 kinds of problem in four short steps, as a guest or with an account. Find the spot by searching for a street, following the phone's location or dragging the pin. An unfinished report is kept for a day
- Track it by reference number, message the council, confirm or reopen the fix, and rate it. A report sent by mistake can be taken back before work starts
- An account puts the reports that need an answer first, and takes the answer right there. It can be deleted by its owner at any time
- Say it instead of typing it: a voice message of up to a minute, heard only by that person and the council staff on the job
- Look up a street without an account: what is broken, what got fixed, which works are planned and when the garbage truck comes. Someone with an account can follow up to three streets, and is told about news there and about collection the evening before
- See emergency numbers and the four problems that go first while storm mode is on
- Share one month of a council as a picture, made from its own reports
- Ask the council a question, share an idea or say thank you, without filing a complaint
- See on the front page what teams across the country are doing now
- Add their name to a problem a neighbour already reported
- See accepted complaints on a public map that joins crowded spots into numbered rings, lists what is in view, shows the progress of each and finds what is near you
- Compare results for the country, a district or one council: how much is fixed, how fast, what is late, which teams did it and how people rated it
- Read notices from the council, and get alerts when something changes. The phone itself can show them while the site is open. Email, text and closed-site phone alerts are built and can be chosen under My details, but **not connected to any service**: nothing is sent until someone follows "Email, text and phone alerts" in `docs/DEPLOY.md`

**Council staff** (English only)

| Role | Can do |
|---|---|
| Field worker | See their own jobs, start work, upload proof of the fix |
| Officer | Set priority, assign, reply, reject, or move a complaint to another council. Can be limited to one department |
| Manager | Everything an officer does, plus see late work passed up to them, and manage the staff of one council |
| Administrator | See every council, add councils, set deadlines and starting priorities, manage all staff |

Officers and managers start on "Today": what needs a person, what is late, what waits for a citizen. "Numbers" holds the charts, tables and spreadsheet. They can see complaints as a list, a board or a map, change many at once, send ready replies in three languages, answer messages from citizens, and find anything with Ctrl+K. The page of a complaint shows the same problem reported nearby, so several reports become one job and everyone who reported it is told. "These keep breaking" names spots with three or more reports of one kind in a year. Managers can publish notices, enter garbage collection days, and turn on storm mode, which puts floods, blocked drains, fallen trees and open manholes first. Field workers get job cards with directions, and can sort them by distance.

It works on phones and computers, in light and dark mode.

Priority sets the deadline: urgent means the next working day, high halves the normal time and low doubles it. Late work moves up to the manager by itself.

It covers all 25 districts: 29 municipal councils, plus one desk per district for everywhere else. An administrator can add urban councils and pradeshiya sabhas in the app.

## Limits and checks

- Only places in Sri Lanka: the map stops at the coast, a pin in the sea or abroad is refused, and phone numbers must be Sri Lankan
- Names, emails, passwords, places, descriptions and photos are checked while typing, and the message sits beside the field
- Rude words, links and phone numbers are refused in public words, in all three languages. The word list is short and will miss some
- Blank and very dark photos are refused. Other photos cannot be judged by the app: they are blurred for staff until opened, never shown to neighbours before the report is accepted, and can be deleted
- Someone whose reports are refused as unsuitable three times in 30 days cannot report for a while
- The database checks the important ones again, so they hold even if someone skips the page
- Guests share 10 reports an hour per internet address and 300 a day per council. Someone signed in has 10 an hour of their own, so people on a busy mobile connection still get through
- One account can add its name to a report once. Guests on one address can do it three times a day

## Weak signal

- After the first visit the site opens with no connection, and a report can be filled in
- A report that cannot be sent waits on the phone and sends itself when the signal is back, as long as the page stays open
- A closed page loses nothing: the answers and photos are kept for a day, and sending twice still makes one report
- Photos are made smaller on a slow connection

## For everyone

Every page is checked against the WCAG 2.2 A and AA rules that a program can judge, in light and dark, and the public pages in all three languages (`e2e/access.spec.ts`). That does not replace trying the site with a screen reader and with real people.

## The look

Every report is drawn as a Sri Lankan name board: Sinhala, Tamil and English, with its number. The logo is a road bent into a C. The colours are king coconut orange, road-line yellow, asphalt and white. On a citizen's account page, yellow means "your turn".

## Run it on your computer

Needs Node.js 22 or newer. No accounts and nothing to pay.

```
npm install
npm run dev
```

Open the address it prints. Practice accounts, all with the password `local-only`:

| Email | Role |
|---|---|
| citizen@example.test | Citizen |
| neighbour@example.test | Another citizen |
| officer@example.test | Officer, Colombo |
| roads.officer@example.test | Officer, Colombo, roads department only |
| field.waste@example.test | Field worker, Colombo, waste |
| field.roads@example.test | Field worker, Colombo, roads |
| manager@example.test | Manager, Colombo |
| admin@example.test | Administrator |
| kandy@example.test | Officer, Kandy. Use it to try two-step sign-in with an authenticator app |

They exist only on your computer. Local data is kept in `.local-data`; stop the app and delete that folder to start fresh. No email is sent: a password reset link is printed in the terminal instead.

## Check it

`npm run check` runs types, build, database rules, browser journeys (uses Microsoft Edge) and download size together.

## Where things are

| Place | What |
|---|---|
| `src/public/` | Landing page, report form, tracking, public map, results and citizen accounts |
| `src/staff/` | Dashboard, complaint list, notices, staff and settings |
| `src/check.ts` | What counts as a real name, phone number, place or description |
| `src/sign.tsx` | The name board |
| `src/fonts/` | Typefaces, cut down for slow connections |
| `src/charts.tsx`, `src/island.ts` | Charts, and the district shapes of the island map |
| `src/i18n.ts`, `src/more-words.ts` | Sinhala, Tamil and English wording. The second file loads later, so the first page stays small |
| `supabase/migrations/` | Tables and all rules: who can do what, and in which order |
| `supabase/places.sql` | Districts, councils, departments, categories and deadlines |
| `supabase/functions/send-alerts/` | Sends email, text and phone alerts once connected |
| `supabase/schedule.sql` | Hourly check for late work, nightly erasing of old details, evening reminder of collection days |
| `dev/` | Local stand-in for Supabase. Never used online |
| `tests/`, `e2e/` | Database and server tests, browser journeys |
| `docs/DEPLOY.md` | Putting it online, backups and restoring |
| `docs/behance/` | Presentation boards, with the text to post beside them |

Built with TypeScript, React, Leaflet with OpenStreetMap, and Postgres on Supabase. Place search by Nominatim, from OpenStreetMap. Icons from Lucide (ISC), typefaces Anek by Ek Type and Yaldevi by Mooniak (both OFL). District shapes from geoBoundaries, made from data © OpenStreetMap contributors (ODbL).

The complaints, people, notices and collection days in the local copy are invented.

## Tools

| Command | What it does |
|---|---|
| `npm run setup-sql` | Joins the database files into one to paste into Supabase |
| `npm run push-keys` | Makes the keys for phone alerts |
| `npm run backup` | Saves an encrypted copy of the live database into `backups/` |
| `npm run restore -- backups/FILE` | Puts a copy into a new, empty database |
| `npm run poster -- https://your-site 6.93440,79.84280 "Place"` | Makes a printable QR poster in `posters/`. The position and name are optional |

## Not finished

- The Sinhala and Tamil wording needs checking by native speakers
- Collection days come from each council. None are built in, because no free, reliable list was found
- Voice messages are not written out or checked by a program. An officer can delete an unsuitable one. Recording has been tried with a pretend microphone, not on real phones
- Deadlines and the map centre of each council are estimates, not official figures
- It has never run on a live Supabase or Cloudflare account
