# Family App: Build Plan

_Updated 5 December 2026 with Chris's answers. Goal: "an app for family daily life", starting with our own household._

> **Note on this repo:** the Daily Me app (single-file PWA, see `README.md`) was also added here on 4 December. The family app is a separate product, so it gets its own folder, `family/`, and its own Vercel project. Nothing in Daily Me's files changes.

## Decisions (Chris, 5 Dec 2026)

| Question | Answer | What it means for the build |
|---|---|---|
| Who is it for? | Our household now, sharing with other families possible later | Build for one family, but keep every row tied to a `family_id` so more families can be added later without a rewrite. No billing or public sign-up yet. |
| Features | Core organiser; meal planning as an extra | Meal planning moves to Phase 2 as an optional module that can be switched on. |
| Devices | iPhone | Design mobile-first for iPhone Safari; test at iPhone sizes. |
| Kids | Yes, a 15-year-old with their own login | A `teen` role: full use of calendar, lists, chores and meals; no access to parent-only settings or the info vault. |
| Calendar | Stand-alone | No Google/Apple sync. Optional one-way `.ics` export later. |
| App store | Web app is enough for now | Progressive web app (PWA), installed via Safari "Add to Home Screen". |
| Hosting | Free tiers: Supabase + Vercel | One Supabase project and one Vercel project on free plans. |
| Name and look | Be creative | Proposal below. |

## Name and look (proposal)

- **Name: "Nestly"**, the family nest. Alternatives if you don't like it: "Huddle", "Homeroom", "Our Table".
- **Feel:** warm and calm, like a kitchen noticeboard, not a work tool.
- **Colours:** terracotta `#D9734E` (primary), sage `#8FA98B`, cream `#FBF6EF` background, charcoal `#2E2A27` text, with a matching dark mode. Each family member picks their own colour, used on calendar events and chores.
- **Type:** rounded sans serif (Nunito or similar), large tap targets, emoji-friendly.
- **App icon:** a simple house-shaped nest on terracotta.

## Tech stack

| Layer | Choice | Why |
|---|---|---|
| App | **Next.js (App Router) + TypeScript** | Runs on Vercel with zero config; fast on iPhone Safari. |
| Styling | Tailwind CSS + shadcn/ui | Quick, consistent, mobile-first, dark mode. |
| PWA | Web app manifest + service worker (Serwist) | "Add to Home Screen", full-screen app feel, offline shell. |
| Backend | **Supabase**: Postgres, Auth, Realtime, Storage | Row-level security keeps family data private; realtime sync for lists. |
| Data | supabase-js + TanStack Query | Caching and optimistic updates (ticks feel instant). |
| Notifications | Web Push (works on iPhone for home-screen web apps, iOS 16.4+) via a Supabase Edge Function or Vercel cron | Event and chore reminders without an App Store app. |
| Tests | Vitest + Testing Library; Playwright with an iPhone profile | Unit and end-to-end. |
| CI | GitHub Actions: lint, type check, tests | On every push to main. |
| Hosting | Vercel project with Root Directory = `family/` | Separate from Daily Me's Vercel setup. |

**Supabase project:** the free plan allows two active projects. Use a **new, separate project** for the family app so its data never mixes with Daily Me users.

## Data model

- **families**: id, name, invite_code, modules (e.g. `{"meals": true}`)
- **members**: id, family_id, user_id, display_name, role (`parent` | `teen`), colour, avatar_url
- **events**: id, family_id, title, starts_at, ends_at, all_day, location, notes, recurrence (RRULE), member_ids, created_by
- **lists**: id, family_id, name, kind (`shopping` | `todo` | `custom`)
- **list_items**: id, list_id, text, quantity, done, done_by, position, added_by
- **chores**: id, family_id, title, recurrence, rotation (ordered member_ids), points
- **chore_done**: id, chore_id, member_id, done_at
- **meals** (Phase 2): id, family_id, date, slot (`breakfast` | `lunch` | `dinner`), recipe_id, note
- **recipes** (Phase 2): id, family_id, title, ingredients (json), url, notes
- **push_subscriptions**: id, member_id, endpoint, keys

Row-level security: a signed-in user sees only rows of families they belong to. Parent-only tables (family settings, info vault) check `role = 'parent'`.

## Phases

### Phase 0: Foundations ✅ done 5 Dec 2026 (see `family/README.md`)
- Scaffold `family/` with Next.js, TypeScript, Tailwind, ESLint, Prettier.
- Supabase project, first migration with the tables above and RLS policies.
- PWA manifest, icon, splash screen, service worker.
- GitHub Actions CI; Vercel project live from day one.

### Phase 1: MVP for our household ✅ (lists, chores, calendar, Today 5 Dec 2026; reminders 6 Dec 2026)
1. **Accounts and family:** sign in with email magic link or Google; first user creates the family; invite link for the partner and the teen; choose colours.
2. **Lists (first, quickest win):** shopping and to-do lists, realtime sync, tick off, reorder, "who added this".
3. **Calendar:** day/week/agenda views sized for iPhone, colour per member, recurring events, filter by person.
4. **Chores:** recurring chores, rotation between members, tick done, weekly overview.
5. **Today screen:** today's events, chores due, shopping list count.
6. **Reminders:** web push for events and chores. Built 6 Dec 2026: a Supabase pg_cron timer calls `/api/reminders` every 5 minutes; push keys are created automatically and kept in the database.

### Phase 2: Meal planning and polish (about 2 to 3 weeks)
- **Meal planner** (optional module): week grid, family recipe box, "add ingredients to shopping list" with duplicates merged.
- Chore points and a simple leaderboard for the teen (parents can award or approve).
- Offline lists: changes queue up in the shop and sync when back online.
- `.ics` export of the family calendar (read-only), if wanted.

### Phase 3: Nice to have
- Family noticeboard / pinned notes.
- Info vault (school contacts, medical info, Wi-Fi), parents only.
- Shared photo album (Supabase Storage).
- Pocket money / budget tracker.

### Phase 4: Opening to other families (only if you decide to)
- Public sign-up and onboarding, privacy policy and terms, GDPR and children's data review.
- Analytics and error tracking (PostHog, Sentry free tiers).
- Native iPhone app via the App Store if the web app isn't enough.

## Non-functional goals
- Opens in under 2 seconds on iPhone; list changes appear on other phones within about a second.
- Readable and easy for everyone: large tap targets, VoiceOver labels.
- Private by default: no ads, no tracking, data isolated per family.

## What Chris needs to do (when Phase 0 starts)
1. Create a new Supabase project (free) and share the project URL and anon key (the anon key is safe to share; the service role key goes into Vercel only).
2. Create a Vercel project from this repo with Root Directory `family/`.
3. Confirm or change the name "Nestly".

## Next step
Start Phase 0: scaffold `family/` and the Supabase schema in this repo.
