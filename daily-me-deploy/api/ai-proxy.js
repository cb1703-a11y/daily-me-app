// api/ai-proxy.js  (Vercel Serverless Function, served at /api/ai-proxy)
//
// Vercel port of netlify/functions/ai-proxy.js. Same logic and limits; only
// the request/response wrapper differs. vercel.json also rewrites the old
// /.netlify/functions/ai-proxy path here so cached clients keep working.
//
// Server-side proxy for Anthropic API calls. Keeps the API key secret and
// enforces free-tier usage limits for both anonymous landing-page visitors
// and logged-in Daily Me / Sanolyze users who aren't Premium yet.
//
// This version uses ONLY Node's built-in modules (crypto + fetch) and talks
// to Firestore directly over its REST API — no npm install / node_modules
// required, so it needs no package.json or build step on Vercel.
//
// Required Vercel environment variables (Project -> Settings -> Environment
// Variables):
//   ANTHROPIC_API_KEY        - your Anthropic API key
//   FIREBASE_PROJECT_ID      - e.g. daily-me-18aee
//   FIREBASE_CLIENT_EMAIL    - from your Firebase service account JSON
//   FIREBASE_PRIVATE_KEY     - from the same JSON file (paste as-is, \n kept)

const crypto = require('crypto');

// ---- Free tier limits (adjust as needed) ----
const ANON_FREE_MESSAGES = 5;          // lifetime, per landing-page session id
const FREE_USER_MONTHLY_MESSAGES = 15; // per calendar month, per logged-in uid

function monthKey() {
  const d = new Date();
  return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0');
}

function base64url(buf) {
  return Buffer.from(buf).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

// ---- Get a Google OAuth2 access token from the service account, using only
//      Node's built-in crypto module to sign the JWT (no libraries needed) ----
async function getAccessToken() {
  const header = { alg: 'RS256', typ: 'JWT' };
  const now = Math.floor(Date.now() / 1000);
  const claimSet = {
    iss: process.env.FIREBASE_CLIENT_EMAIL,
    scope: 'https://www.googleapis.com/auth/datastore',
    aud: 'https://oauth2.googleapis.com/token',
    exp: now + 3600,
    iat: now,
  };
  const unsigned = base64url(JSON.stringify(header)) + '.' + base64url(JSON.stringify(claimSet));
  const privateKey = (process.env.FIREBASE_PRIVATE_KEY || '').replace(/\\n/g, '\n');
  const signature = crypto.createSign('RSA-SHA256').update(unsigned).sign(privateKey);
  const jwt = unsigned + '.' + base64url(signature);

  const resp = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: 'grant_type=' + encodeURIComponent('urn:ietf:params:oauth:grant-type:jwt-bearer') + '&assertion=' + encodeURIComponent(jwt),
  });
  const data = await resp.json();
  if (!data.access_token) throw new Error('Google auth failed: ' + JSON.stringify(data));
  return data.access_token;
}

function firestoreBase() {
  return 'https://firestore.googleapis.com/v1/projects/' + process.env.FIREBASE_PROJECT_ID + '/databases/(default)/documents';
}

async function getDoc(token, path) {
  const resp = await fetch(firestoreBase() + '/' + path, { headers: { Authorization: 'Bearer ' + token } });
  if (resp.status === 404) return null;
  if (!resp.ok) throw new Error('Firestore get failed: ' + resp.status);
  const doc = await resp.json();
  const out = {};
  Object.keys(doc.fields || {}).forEach(function (k) {
    const v = doc.fields[k];
    if (v.integerValue !== undefined) out[k] = parseInt(v.integerValue, 10);
    else if (v.stringValue !== undefined) out[k] = v.stringValue;
    else if (v.booleanValue !== undefined) out[k] = v.booleanValue;
  });
  return out;
}

async function patchDoc(token, path, fields) {
  const fsFields = {};
  Object.keys(fields).forEach(function (k) {
    const v = fields[k];
    if (typeof v === 'number') fsFields[k] = { integerValue: String(v) };
    else if (typeof v === 'boolean') fsFields[k] = { booleanValue: v };
    else fsFields[k] = { stringValue: String(v) };
  });
  const mask = Object.keys(fields).map(function (f) { return 'updateMask.fieldPaths=' + encodeURIComponent(f); }).join('&');
  const resp = await fetch(firestoreBase() + '/' + path + '?' + mask, {
    method: 'PATCH',
    headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
    body: JSON.stringify({ fields: fsFields }),
  });
  if (!resp.ok) throw new Error('Firestore patch failed: ' + resp.status);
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

  const { sessionId, uid, messages, system, max_tokens, model } = body;
  if (!messages || (!sessionId && !uid)) return send(400, 'Missing sessionId/uid or messages');

  try {
    const token = await getAccessToken();

    let isPremium = false;
    let usagePath;
    if (uid) {
      const userDoc = await getDoc(token, 'users/' + uid);
      isPremium = !!(userDoc && userDoc.isPremium);
      usagePath = 'aiUsage/user_' + uid;
    } else {
      usagePath = 'aiUsage/anon_' + sessionId;
    }

    let usage = (await getDoc(token, usagePath)) || { count: 0, month: monthKey() };
    if (uid && usage.month !== monthKey()) usage = { count: 0, month: monthKey() };

    if (!isPremium) {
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
      await patchDoc(token, usagePath, { count: (usage.count || 0) + 1, month: monthKey() });
    }

    return send(resp.status, data);
  } catch (err) {
    console.error('ai-proxy error:', err);
    return send(500, { error: 'server_error', message: String(err) });
  }
};
