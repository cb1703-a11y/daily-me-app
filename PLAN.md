# Family App: Build Plan

_Drafted 3 December 2026. Goal from Chris: "an app for family daily life". The repo was empty, so this plan describes a family organiser for everyday routines. Answer the open questions below and the plan will be adjusted._

## Open questions for Chris

1. **Who is it for?** Just your household, or something other families could sign up for too? (This decides how much we invest in onboarding, privacy and billing.)
2. **Which features matter most?** The draft MVP is a shared calendar, shopping/to-do lists and chores. Are there must-haves missing (meal planning, budget, photos, location sharing, school info)?
3. **Which devices?** iPhone, Android, web, or a mix? Do kids have their own phones?
4. **Kids' accounts:** should children log in themselves (with limited permissions), or are they just profiles the parents manage?
5. **Existing tools:** do you want to sync with Google Calendar (or Apple/Outlook), or keep the app's calendar standalone?
6. **App stores:** happy to start as a web app you add to your home screen, and publish to the App Store / Play Store later?
7. **Budget and hosting:** fine to start on free tiers (Supabase, Netlify/Vercel, Expo), moving to paid plans only if usage grows?
8. **Name and look:** any name, colours or style in mind?

## Vision

One shared place where a family organises everyday life: who is doing what and when, what needs buying, and whose turn it is to empty the dishwasher. It should be fast to open, simple enough for kids and grandparents, and update instantly for everyone.

## Proposed tech stack

| Layer | Choice | Why |
|---|---|---|
| App | **Expo (React Native) + TypeScript**, with Expo Router | One codebase for iOS, Android and web. |
| UI | Tamagui or NativeWind (Tailwind for React Native) | Consistent styling across platforms, dark mode. |
| Backend | **Supabase** (Postgres, Auth, Realtime, Storage, Edge Functions) | Hosted, generous free tier, row-level security keeps each family's data private, realtime sync built in. |
| State / data | TanStack Query + Supabase client | Caching, offline-friendly reads, optimistic updates. |
| Notifications | Expo Push Notifications | Reminders for events, chores, list changes. |
| Web hosting | Netlify (connector already available) or Vercel | Hosts the web build. |
| Mobile builds | EAS Build / EAS Update | Store builds and over-the-air updates. |
| Testing | Jest + React Native Testing Library; Playwright for web | Unit and end-to-end coverage. |
| CI | GitHub Actions | Lint, type check and tests on every push. |

**Simpler alternative:** if mobile stores are not a goal, a Next.js PWA on the same Supabase backend is quicker to ship. The data model below works for both.

## Core data model

- **families**: id, name, created_by, invite_code
- **members**: id, family_id, user_id (nullable for kids without logins), display_name, role (`parent` | `child` | `other`), colour, avatar_url
- **events**: id, family_id, title, start, end, all_day, location, recurrence_rule, assignee_ids, created_by
- **lists**: id, family_id, name, type (`shopping` | `todo` | `custom`)
- **list_items**: id, list_id, text, quantity, done, done_by, position
- **chores**: id, family_id, title, recurrence_rule, assignee_rotation, points
- **chore_completions**: id, chore_id, member_id, completed_at, approved_by
- **notes / messages** (phase 3): id, family_id, author_id, body, pinned

Row-level security: a user can read and write only rows whose `family_id` belongs to a family they are a member of. Children get read access plus limited writes (tick items, complete chores).

## Phases

### Phase 0: Foundations (about 1 week)
- Initialise the Expo + TypeScript project, linting, formatting, folder structure.
- Create the Supabase project, schema migrations and row-level security policies.
- GitHub Actions CI (lint, type check, tests).
- Deploy an empty web build so there is a live URL from day one.

### Phase 1: MVP (about 3 to 4 weeks)
- **Accounts and families:** sign up / log in (email magic link, Google, Apple), create a family, invite others by link or code, add child profiles.
- **Shared calendar:** day, week and month views, colour-coded by member, recurring events, filter by person.
- **Lists:** shopping and to-do lists with realtime sync, tick off, reorder, "who added this".
- **Chores:** assign or rotate chores, mark done, simple weekly view.
- **Home screen:** today at a glance (events, due chores, list counts).
- **Push notifications:** event reminders and chore due alerts.

### Phase 2: Making it sticky (about 3 weeks)
- Chore points and rewards for kids, with parent approval.
- Meal planner that adds ingredients to the shopping list.
- Google / Apple calendar import and sync.
- Offline support for lists (queue changes, sync when back online).
- Home-screen widgets (today's events, shopping list).

### Phase 3: Nice to have
- Family message board / pinned notes.
- Shared photo album.
- Important info vault (school contacts, medical info, Wi-Fi password), access restricted to parents.
- Optional location check-ins ("arrived at school").
- Budget / pocket money tracker.

### Phase 4: Launch (if opening to other families)
- App Store and Play Store listings, privacy policy, terms, GDPR/children's data review (COPPA / UK Age Appropriate Design Code).
- Analytics and crash reporting (PostHog, Sentry).
- Pricing (free plan plus paid family plan) if wanted.

## Non-functional goals
- Opens to the home screen in under 2 seconds; list changes appear on other devices within 1 second.
- Accessible: large tap targets, screen-reader labels, readable for kids and older relatives.
- Private by default: no ads, no data sharing, family data isolated by row-level security.

## Next steps
1. Chris answers the open questions above.
2. Adjust the feature list and stack based on those answers.
3. Start Phase 0: scaffold the Expo project and Supabase schema in this repo.
4. Build Phase 1 feature by feature, starting with accounts and families, then lists (quickest win), then calendar, then chores.
