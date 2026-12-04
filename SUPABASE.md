# Moving Daily Me from Firebase to Supabase

The code on this branch already uses Supabase for logins, the database and the AI usage limits.
What's left are the account steps only you can do, then a test, then the switch.
Firebase is only ever **read** during the move, so the old app keeps working until you switch
and you can always roll back.

## What changes

| Before (Firebase) | After (Supabase) |
|---|---|
| Firebase Auth: email + password, Google | Supabase Auth: email + password, Google |
| Firestore `entries`, `circles`, `invites`, `feed` | Postgres tables with the same names |
| Firestore `users/{uid}.isPremium` | `profiles.is_premium` |
| Firestore `aiUsage` | `ai_usage` (server only) |
| Firebase Storage | not used by the app, nothing to move |

Privacy fixes that come with it:
- **Community data**: the old app downloaded every user's circles, invites and feed posts and
  filtered them in the browser. Now the database only returns rows you're allowed to see
  (row-level security, see `supabase/migrations/20261203000000_init.sql`).
- **AI proxy**: the old proxy trusted whatever `uid` the browser sent, so anyone could use a
  Premium user's id. Now it checks the user's login token with Supabase.

## Part 1: Set up Supabase (about 20 minutes)

1. **Create the project.** At [supabase.com/dashboard](https://supabase.com/dashboard), click
   **New project**. Pick the region closest to most of your users and save the database password
   somewhere safe.
2. **Create the tables.** Open **SQL Editor**, paste the whole of
   `supabase/migrations/20261203000000_init.sql`, and click **Run**. It should say "Success. No rows returned".
3. **Login settings.** Go to **Authentication → URL Configuration**:
   - **Site URL**: your own Vercel production address, exactly as Vercel shows it
     (for this project `https://daily-me-app-rose.vercel.app`). Never use an address you don't own:
     Supabase sends people there whenever a redirect isn't on the list below.
   - **Redirect URLs**: add your production address with `/**` on the end
     (`https://daily-me-app-rose.vercel.app/**`), plus `https://*-boos-family.vercel.app/**` for preview deployments.
4. **Email sending (important).** Supabase's built-in email only sends to your own team's
   addresses, so password-reset and confirmation emails won't reach real users. Under
   **Authentication → Emails → SMTP Settings**, connect an email service (for example Resend,
   which has a free plan). Until that's done:
   - go to **Authentication → Sign In / Providers → Email** and turn **Confirm email** off,
     which matches how the app works today, and
   - know that "Forgot password?" emails will only reach you.
5. **Google sign-in.** In **Authentication → Sign In / Providers → Google**, turn it on and copy
   the **Callback URL** it shows (`https://<ref>.supabase.co/auth/v1/callback`). Then in
   [Google Cloud Console → APIs & Services → Credentials](https://console.cloud.google.com/apis/credentials),
   select the `daily-me-18aee` project and open the existing **Web client** OAuth client that
   Firebase created. Add that Callback URL under **Authorized redirect URIs** and save.
   Copy its **Client ID** and **Client secret** back into Supabase and save.
6. **Get the keys.** In **Project Settings → API Keys** (or **API**):
   - **Project URL** and the **anon / publishable** key are public. Send them to me in the thread,
     or paste them into the two lines near the top of `daily-me-deploy/index.html`
     (`SUPABASE_URL` and `SUPABASE_ANON_KEY`).
   - The **service_role / secret** key is private. Never paste it into the app or the chat.
7. **Add the variables in Vercel** (Project → Settings → Environment Variables):
   - `SUPABASE_URL` = the Project URL
   - `SUPABASE_ANON_KEY` = the anon / publishable key
   - `SUPABASE_SERVICE_ROLE_KEY` = the service_role / secret key
   - keep `ANTHROPIC_API_KEY`. The three `FIREBASE_*` variables can go once you've switched.

## Part 2: Copy accounts and data

You run this on your own computer. It needs [Node.js](https://nodejs.org) 18 or newer, and no installs.

1. **Firebase service account.** Firebase console → ⚙️ Project settings → **Service accounts** →
   **Generate new private key**. Save the file as `firebase-service.json` in the repo folder.
   It's already in `.gitignore`, so it won't be committed. Delete it when you're done.
2. **Password hash settings** (so people keep their passwords). Firebase console →
   **Authentication → Users** → the **⋮** menu above the user list → **Password hash parameters**.
   Note `base64_signer_key`, `base64_salt_separator`, `rounds` and `mem_cost`.
3. **Set the variables** in a terminal opened in the repo folder (macOS/Linux shown; on Windows
   PowerShell use `$env:NAME="value"`):
   ```sh
   export FIREBASE_SERVICE_ACCOUNT=./firebase-service.json
   export FIREBASE_HASH_SIGNER_KEY='…base64_signer_key…'
   export FIREBASE_HASH_SALT_SEPARATOR='…base64_salt_separator…'
   export FIREBASE_HASH_ROUNDS=8          # your value
   export FIREBASE_HASH_MEM_COST=14       # your value
   export SUPABASE_URL='https://<ref>.supabase.co'
   export SUPABASE_SERVICE_ROLE_KEY='…service_role key…'
   ```
4. **Dry run.** This only reads Firebase and prints counts:
   `node scripts/migrate-firebase-to-supabase.mjs --dry-run`
5. **Your account only.** `node scripts/migrate-firebase-to-supabase.mjs --only-email=you@example.com`
   Then open the Vercel preview of this branch, sign in with your usual password (or Google), and
   check your entries, the AI and the Community tab.
6. **Everyone.** `node scripts/migrate-firebase-to-supabase.mjs`
   It's safe to run more than once: it matches users by email and rows by their Firestore id,
   so a second run updates rows instead of duplicating them.

How each kind of user ends up:
- **Email + password**: same password, nothing to do. If a password hash is ever rejected, the
  script still creates the account and that person uses "Forgot password?" once.
- **Google**: they tap "Continue with Google" as usual, and Supabase links it to the copied account.

## Part 3: Switch over

1. Merge this branch and let Vercel deploy it.
2. **Run the full migration once more** right after the deploy. That picks up anything people
   logged on the old app in the meantime (old cached copies keep writing to Firebase until they reload).
3. Once Vercel is live, point Netlify at Vercel (see `VERCEL.md`).
4. After a couple of weeks with no problems: remove the `FIREBASE_*` variables, delete the
   service account key in Firebase, and later shut down the Firebase project.

**Rolling back** means deploying the previous `index.html` and `api/ai-proxy.js`. Firebase was never changed.

## Things to know

- Old invite links (with a Firebase id) still work: the app looks up the new id.
- Email invites now show up for the invited person when they sign in with that email.
  Before, they were saved but never shown.
- `profiles.is_premium` is the new Premium switch. Set it in **Table Editor → profiles**.
  Users can't change it themselves.
- The Netlify function (`netlify/functions/ai-proxy.js`) still talks to Firestore. It only
  serves the old Netlify copy of the app until that site redirects to Vercel.

## Follow-up before early 2027: new API key format

Supabase is retiring the legacy `anon` / `service_role` keys in early 2027. Before then:
1. In Supabase → Project Settings → API Keys, create a **publishable** key and a **secret** key.
2. Put the publishable key in `index.html` (`SUPABASE_ANON_KEY`), and while doing so update the
   supabase-js version in the import line to the current 2.x release.
3. In Vercel, set `SUPABASE_ANON_KEY` to the publishable key and `SUPABASE_SERVICE_ROLE_KEY` to the secret key.
   The AI proxy already sends `sb_secret_…` keys the way Supabase asks (in the `apikey` header only).
4. Test sign-in and the AI on a preview, then disable the legacy keys in Supabase.
