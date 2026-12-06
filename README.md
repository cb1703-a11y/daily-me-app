# Daily Me – project export (from the Claude.ai "Daily me" project, 3 Dec 2026)

## Current files (start here)
- `daily-me-deploy/` – **latest app, ready to deploy** (v2.10, build 2026-09-30a). Drag this folder onto Netlify site `daily-me` (daily-me.netlify.app).
  - `index.html` – the whole PWA (single file)
  - `netlify/functions/ai-proxy.js` – server-side Anthropic proxy with free-tier limits (Node built-ins only, no npm)
  - `netlify.toml`
  - `api/ai-proxy.js` + `vercel.json` + `.vercelignore` – Vercel version of the same proxy (served at `/api/ai-proxy`; the old `/.netlify/functions/ai-proxy` path is rewritten to it). Vercel project Root Directory = `daily-me-deploy`. See `VERCEL.md`.
- `dailyme-landing (9).html` – **latest landing page** (build 2026-09-28a), deployed on Netlify site `dailyme-info` (dailyme-info.netlify.app). Rename to `index.html` when deploying.
- `files/` – the two review PDFs (App UX challenge, Landing page challenge, 31 Aug 2026)

## Older app versions (history only)
`index (67/68/69).html` v2.9 · `index (74).html` v2.11 build 09-04c · `index (75).html` v2.10 build 09-04c · `index (76).html` and `claude/index (77)…` v2.10 build 09-25a.
`ai-proxy.js` and `netlify.toml` in the root are identical copies of the ones in `daily-me-deploy/`.

**Not included:** older versions `index (70/71/73).html` and `dailyme-landing (2)–(8).html` – all superseded by the files above.

## Key facts
- **Redesign + rename to Sanolyze (Dec 2026, branch `claude/project-thread-d8tgrx`):** light theme by default with automatic dark mode, Figtree font, bottom bar Today / Insights / You plus a coral "+" log button. The old Track tab is now the entry screen opened from the "+" sheet (tabs hidden); Trends and Report share the Insights tab; Circle opens from You. Proposal: https://claude.ai/artifact/QNLfAXePtSgAYEzeTLLkqg
- Stack: single `index.html`, vanilla JS, **Supabase** (Auth + Postgres with row-level security; moved from Firebase on 2026-12-03, see `SUPABASE.md`), Chart.js 4.4, jsPDF + autotable, SheetJS. supabase-js 2.49 via jsDelivr. Schema: `supabase/migrations/`. One-off Firebase import: `scripts/migrate-firebase-to-supabase.mjs`.
- AI: Claude Haiku (`claude-haiku-4-5-20251001`) via `/api/ai-proxy` (Netlify redirects this to its function; Vercel serves it natively). Limits: 5 lifetime (anonymous), 15/month (logged in), unlimited if `profiles.is_premium`. Optional own API key in Profile bypasses the proxy.
- Env vars needed (Vercel): `ANTHROPIC_API_KEY`, `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`. (The old Netlify function still uses `FIREBASE_*` until Netlify is retired.)
- 5 languages (EN, DE, ES, FR, VI) – every new UI string goes into the `I18N` table (by key) or the `TX` phrase table (English text → DE/ES/FR/VI). An auto-translator applies `TX` to all text, placeholders and toasts; use `tx('Text {0}', value)` for text with numbers or names.
- Planned new product name: "Sanolyze" ("Daily Me" name conflict).

## Working rules (carried over)
- Bump the `<!-- Daily Me vX.Y build: YYYY-MM-DDx -->` stamp on every change (Netlify cache check).
- After each change: div-balance check + `node --check` on the inline scripts.
- Mockup/pilot first for bigger UI changes; extend existing tabs instead of adding new nav items.
- Keep `ai-proxy.js` dependency-free (drag-and-drop deploy).
- Prefer the Supabase database over localStorage for anything that must survive a device change.
- Landing page demo uses synthetic data only – never real user data.

## Open items
- Landing page "Try the AI" calls `/.netlify/functions/ai-proxy` relatively – it only works if the function is also deployed on the `dailyme-info` site.
- Next feature idea: community recipes as a 5th sub-view in the Report tab.
