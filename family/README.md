# Nestly: the family app

Our family's calendar, lists and chores in one place. An iPhone web app (PWA) built with Next.js, Supabase and Vercel. The full roadmap is in [`../PLAN.md`](../PLAN.md).

> This folder is separate from the Daily Me app in the rest of this repo. It has its own Supabase project and its own Vercel project.

## Status

**Phase 0 done:** sign in (email link or Google), create a family, invite a parent or teen with a code, Today screen, tab bar, app icon, "Add to Home Screen" support, database with row-level security, CI.
**Phase 1 (5 Dec 2026):** shared lists, chores with turn rotation, calendar (week strip, colour per person, green "Whole family" colour, daily/weekly repeats, filter by person), Today screen. Everything syncs live between phones.
**Push reminders:** run `supabase/migrations/20261206010000_push_reminders.sql` once in the Supabase SQL editor. It sets up a 5-minute timer (pg_cron + pg_net) that calls `/api/reminders`; push keys are generated on the first run. Then turn reminders on in the Family tab of the home-screen app. Timed events: 30 min before; all-day: 7:00; open chores: 17:00 (weekly ones on Sunday).

## One-time setup (about 15 minutes)

### 1. Supabase (database and logins)
1. At [supabase.com/dashboard](https://supabase.com/dashboard) click **New project**. Name it `nestly`, pick a region near you (e.g. Singapore), save the database password.
2. Open **SQL Editor**, paste all of [`supabase/migrations/20261205000000_family_init.sql`](supabase/migrations/20261205000000_family_init.sql) and click **Run**.
3. Open **Project Settings > API Keys** (or **API**) and copy the **Project URL** and the **anon / publishable** key. Never use the service role / secret key in this app.
4. Sign-in uses email + password (works inside the iPhone home-screen app, needs no emails): **Authentication > Sign In / Providers > Email**, turn **Confirm email** off and save.

### 2. Vercel (hosting)
1. At [vercel.com/new](https://vercel.com/new) import `cb1703-a11y/family-app`.
2. Set **Root Directory** to `family`. Framework preset: Next.js.
3. Under **Environment Variables** add:
   - `NEXT_PUBLIC_SUPABASE_URL` = your Project URL
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY` = your anon / publishable key
4. Click **Deploy**. Note the address, e.g. `https://nestly-xyz.vercel.app`.

### 3. Connect the two
In Supabase, **Authentication > URL Configuration**:
- **Site URL**: your Vercel address.
- **Redirect URLs**: add your Vercel address and `http://localhost:3000`.

### 4. Put it on your iPhone
Open the Vercel address in **Safari**, tap **Share > Add to Home Screen**. Sign in, create the family, then in the **Family** tab create invite codes for your partner and your teen.

## Development

```bash
cd family
cp .env.example .env.local   # fill in the two values
npm install
npm run dev                  # http://localhost:3000
npm run lint && npm run typecheck && npm test && npm run build
```

Database changes go in a new file in `supabase/migrations/` (never edit one that has already been run). CI runs every migration against Postgres plus the security smoke test in `supabase/tests/`.

## How it's built
- `src/lib/family.tsx`: loads the signed-in person, their family and members; drives the sign-in → setup → app flow (`src/components/Gate.tsx`).
- All data access goes straight from the browser to Supabase. Row-level security means each person only ever sees their own family's rows; teens can use lists, calendar and chores but can't invite people, change roles or manage chores.
- Roles: `parent` and `teen`. Invite codes are single-use and expire after 7 days.
