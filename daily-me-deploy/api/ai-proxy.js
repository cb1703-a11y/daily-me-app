// api/ai-proxy.js  (Vercel Serverless Function, served at /api/ai-proxy)
//
// Server-side proxy for Anthropic API calls. Keeps the API key secret and
// enforces free-tier usage limits for both anonymous landing-page visitors
// and logged-in Daily Me / Sanolyze users who aren't Premium yet.
//
// Storage is Supabase (moved from Firestore on 2026-12-03). Uses ONLY Node
// built-ins (fetch) and Supabase's REST API — no npm install, no package.json.
//
// Who is calling:
//   - Logged-in users send `Authorization: Bearer <Supabase access token>`.
//     The token is verified with Supabase Auth, so a caller can no longer claim
//     someone else's uid (the old version trusted a `uid` field in the body).
//   - Everyone else is anonymous and identified by `sessionId` in the body.
//
// Required Vercel environment variables (Project -> Settings -> Environment Variables):
//   ANTHROPIC_API_KEY          - your Anthropic API key
//   SUPABASE_URL               - https://<project-ref>.supabase.co
//   SUPABASE_SERVICE_ROLE_KEY  - Project Settings -> API Keys -> service_role / secret key.
//                                SERVER ONLY: never put this in index.html.
//   SUPABASE_ANON_KEY          - the public anon / publishable key (used to verify user tokens)

// ---- Free tier limits (adjust as needed) ----
const ANON_FREE_MESSAGES = 5;          // lifetime, per landing-page session id
const FREE_USER_MONTHLY_MESSAGES = 15; // per calendar month, per logged-in user

function monthKey() {
  const d = new Date();
  return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0');
}

function sbUrl(path) {
  return (process.env.SUPABASE_URL || '').replace(/\/+$/, '') + path;
}

function serviceHeaders(extra) {
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  // Legacy service_role keys are JWTs and go in both headers; new sb_secret_... keys go in apikey only.
  const h = key && key.startsWith('sb_') ? { apikey: key } : { apikey: key, Authorization: 'Bearer ' + key };
  return Object.assign(h, extra || {});
}

// Returns the Supabase user id for a valid access token, or null.
async function verifyUser(accessToken) {
  const resp = await fetch(sbUrl('/auth/v1/user'), {
    headers: { apikey: process.env.SUPABASE_ANON_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY, Authorization: 'Bearer ' + accessToken },
  });
  if (!resp.ok) return null;
  const user = await resp.json();
  return user && user.id ? user.id : null;
}

async function selectOne(table, filter, columns) {
  const resp = await fetch(sbUrl('/rest/v1/' + table + '?select=' + columns + '&' + filter + '&limit=1'), {
    headers: serviceHeaders(),
  });
  if (!resp.ok) throw new Error('Supabase select ' + table + ' failed: ' + resp.status);
  const rows = await resp.json();
  return rows[0] || null;
}

async function incrementUsage(key, resetMonthly) {
  const resp = await fetch(sbUrl('/rest/v1/rpc/increment_ai_usage'), {
    method: 'POST',
    headers: serviceHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify({ p_key: key, p_month: monthKey(), p_reset_monthly: resetMonthly }),
  });
  if (!resp.ok) throw new Error('Supabase increment_ai_usage failed: ' + resp.status);
}

module.exports = async function handler(req, res) {
  function send(status, payload) {
    res.statusCode = status;
    if (typeof payload === 'string') {
      res.setHeader('Content-Type', 'text/plain; charset=utf-8');
      res.end(payload);
    } else {
      res.setHeader('Content-Type', 'application/json');
      res.end(JSON.stringify(payload));
    }
  }

  if (req.method !== 'POST') return send(405, 'Method not allowed');

  let body = req.body;
  if (typeof body === 'string') {
    try { body = JSON.parse(body || '{}'); } catch { return send(400, 'Invalid JSON'); }
  }
  if (!body || typeof body !== 'object') return send(400, 'Invalid JSON');

  const { sessionId, messages, system, max_tokens, model } = body;
  const authHeader = (req.headers && (req.headers.authorization || req.headers.Authorization)) || '';
  const accessToken = /^Bearer\s+(.+)$/i.test(authHeader) ? authHeader.replace(/^Bearer\s+/i, '').trim() : '';
  if (!messages || (!sessionId && !accessToken)) return send(400, 'Missing sessionId or messages');

  try {
    let uid = null;
    if (accessToken) {
      uid = await verifyUser(accessToken);
      if (!uid && !sessionId) return send(401, { error: 'invalid_token', message: 'Please sign in again.' });
    }

    let isPremium = false;
    let usageKey;
    if (uid) {
      const profile = await selectOne('profiles', 'id=eq.' + encodeURIComponent(uid), 'is_premium');
      isPremium = !!(profile && profile.is_premium);
      usageKey = 'user_' + uid;
    } else {
      usageKey = 'anon_' + String(sessionId).slice(0, 100);
    }

    if (!isPremium) {
      let usage = (await selectOne('ai_usage', 'key=eq.' + encodeURIComponent(usageKey), 'count,month')) || { count: 0, month: monthKey() };
      if (uid && usage.month !== monthKey()) usage = { count: 0, month: monthKey() };
      const limit = uid ? FREE_USER_MONTHLY_MESSAGES : ANON_FREE_MESSAGES;
      if (usage.count >= limit) {
        return send(402, {
          error: 'limit_reached',
          message: uid ? 'Free monthly AI limit reached. Upgrade to Premium for unlimited access.' : 'Free trial limit reached. Sign up in the app to keep using AI features.',
          limit, used: usage.count,
        });
      }
    }

    const resp = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-api-key': process.env.ANTHROPIC_API_KEY, 'anthropic-version': '2023-06-01' },
      body: JSON.stringify({ model: model || 'claude-haiku-4-5-20251001', max_tokens: max_tokens || 500, system: system || undefined, messages }),
    });
    const data = await resp.json();

    if (resp.ok && !isPremium) {
      await incrementUsage(usageKey, !!uid);
    }

    return send(resp.status, data);
  } catch (err) {
    console.error('ai-proxy error:', err);
    return send(500, { error: 'server_error', message: 'Something went wrong. Please try again.' });
  }
};
