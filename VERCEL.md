# Moving Daily Me from Netlify to Vercel

The app (`daily-me-deploy/`) now runs on both hosts:

| | Netlify | Vercel |
|---|---|---|
| AI proxy | `netlify/functions/ai-proxy.js` | `api/ai-proxy.js` |
| Config | `netlify.toml` | `vercel.json` (+ `.vercelignore`) |
| App calls | `/api/ai-proxy` (redirected to the function) | `/api/ai-proxy` (native) |

The old path `/.netlify/functions/ai-proxy` still works on Vercel through a rewrite, so phones with a cached older app keep working. Invite links now use the address the app is running on rather than a hard-coded `daily-me.netlify.app`.

## 1. Collect your secrets from Netlify (5 min)
Netlify → site **daily-me** → **Site configuration → Environment variables**. Open each one and copy its value somewhere safe for the next step:
- `ANTHROPIC_API_KEY`
- `FIREBASE_PROJECT_ID` (should be `daily-me-18aee`)
- `FIREBASE_CLIENT_EMAIL`
- `FIREBASE_PRIVATE_KEY` (copy the whole thing, including `-----BEGIN PRIVATE KEY-----` and `-----END PRIVATE KEY-----`)

## 2. Create the Vercel project (10 min)
1. Go to vercel.com and **Sign up / Log in with GitHub**.
2. **Add New… → Project**. If `daily-me-app` is not listed, click **Adjust GitHub App Permissions** and give Vercel access to `cb1703-a11y/daily-me-app`. Then click **Import**.
3. On the configure screen:
   - **Project Name**: `daily-me` (this gives `daily-me.vercel.app` if it's free; otherwise pick something like `daily-me-app`).
   - **Framework Preset**: `Other`.
   - **Root Directory**: click **Edit** and choose `daily-me-deploy`. This matters: the repo root has old versions, the app lives in this folder.
   - **Build and Output Settings**: leave everything empty/default (no build step).
   - **Environment Variables**: add the four variables from step 1, same names, same values. Paste the private key as-is.
4. Click **Deploy**. After ~30 seconds you get a URL like `https://daily-me.vercel.app`.

Every push to `main` now redeploys automatically. Other branches get their own preview URL.

## 3. Allow the new address in Firebase (2 min, don't skip)
Login will fail on the new address until Firebase knows about it.
Firebase Console → project **daily-me-18aee** → **Authentication → Settings → Authorized domains → Add domain** → enter `daily-me.vercel.app` (your exact Vercel domain, without `https://`). Add your custom domain too if you use one later.

## 4. Test on the Vercel URL
1. Open the Vercel URL, check the build stamp (view source, line 2 should say `build: 2026-12-03a`).
2. Log in, check your data shows up (it comes from Firestore, so it's all there).
3. Ask the AI something. If it fails: Vercel → project → **Logs**, filter on `/api/ai-proxy`. The usual cause is a mistyped env var; after fixing one, go to **Deployments → ⋯ → Redeploy** (env var changes only apply to new deployments).

## 5. Domain
- No custom domain: you're done, the address is `xxx.vercel.app`.
- Own domain (for example a future `sanolyze.com`): Vercel → project → **Settings → Domains → Add**, then set the DNS records Vercel shows at your registrar. Add that domain to Firebase authorized domains as well (step 3).

## 6. Landing page (`dailyme-info`)
The landing page is a separate Netlify site. Its buttons link to `daily-me.netlify.app` and its "Try the AI" box calls the proxy on its own site. Options:
- Leave it on Netlify for now and just update the links to the new app address, or
- Move it too: a second Vercel project with its own folder (Claude can prepare this once the app address is final).

## 7. Turn off the Netlify app (only after step 4 works)
Don't delete the Netlify site straight away: people have `daily-me.netlify.app` bookmarked or installed as a home-screen app, and that address can't be moved to Vercel. Instead, replace it with a forwarder:
1. Make a folder containing just a `netlify.toml` with:
   ```toml
   [[redirects]]
     from = "/*"
     to = "https://daily-me.vercel.app/:splat"
     status = 301
     force = true
   ```
2. Drag that folder onto the **daily-me** site's **Deploys** page.
3. Remove the env vars from Netlify (**Site configuration → Environment variables**) so the API key only lives on Vercel.
4. After a few months, delete the Netlify site if you like.

Note: anything a user stored only in the browser (localStorage) stays with the old address. Everything in Firestore follows them after login.

## Plan note
Vercel's free **Hobby** plan is for personal, non-commercial use. Once Daily Me charges for Premium, Vercel expects the **Pro** plan.
