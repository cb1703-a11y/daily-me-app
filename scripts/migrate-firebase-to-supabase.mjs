#!/usr/bin/env node
// Copies Daily Me accounts and data from Firebase (Auth + Firestore) into Supabase.
//
// No npm install needed: Node 18+ built-ins only.
//
// Run from the repo root:
//   node scripts/migrate-firebase-to-supabase.mjs --dry-run                 # read Firebase only, write nothing
//   node scripts/migrate-firebase-to-supabase.mjs --only-email=you@x.com    # migrate one account (test first!)
//   node scripts/migrate-firebase-to-supabase.mjs                           # migrate everyone
//
// Safe to re-run: users are matched by email, and rows by their Firestore id (legacy_id),
// so a second run updates instead of duplicating. Firebase is only ever READ.
//
// Needs these environment variables (see SUPABASE.md):
//   FIREBASE_SERVICE_ACCOUNT    path to the service account JSON (Firebase console ->
//                               Project settings -> Service accounts -> Generate new private key)
//   FIREBASE_HASH_SIGNER_KEY    } Firebase console -> Authentication -> Users -> ⋮ ->
//   FIREBASE_HASH_SALT_SEPARATOR}   "Password hash parameters" (base64_signer_key,
//   FIREBASE_HASH_ROUNDS        }   base64_salt_separator, rounds, mem_cost).
//   FIREBASE_HASH_MEM_COST      }   Without these, password users must use "Forgot password?" once.
//   SUPABASE_URL                https://<project-ref>.supabase.co
//   SUPABASE_SERVICE_ROLE_KEY   service_role / secret key (keep it private)

import crypto from 'node:crypto';
import fs from 'node:fs';

const args = Object.fromEntries(process.argv.slice(2).map((a) => {
  const [k, ...v] = a.replace(/^--/, '').split('=');
  return [k, v.length ? v.join('=') : true];
}));
const DRY = !!args['dry-run'];
const ONLY_EMAIL = typeof args['only-email'] === 'string' ? args['only-email'].toLowerCase() : null;

function need(name) {
  const v = process.env[name];
  if (!v) { console.error('Missing environment variable ' + name + ' (see SUPABASE.md)'); process.exit(1); }
  return v;
}

const sa = JSON.parse(fs.readFileSync(need('FIREBASE_SERVICE_ACCOUNT'), 'utf8'));
const PROJECT = sa.project_id;
const SB_URL = DRY ? process.env.SUPABASE_URL : need('SUPABASE_URL').replace(/\/+$/, '');
const SB_KEY = DRY ? process.env.SUPABASE_SERVICE_ROLE_KEY : need('SUPABASE_SERVICE_ROLE_KEY');
const HASH = {
  signerKey: process.env.FIREBASE_HASH_SIGNER_KEY,
  saltSep: process.env.FIREBASE_HASH_SALT_SEPARATOR,
  rounds: process.env.FIREBASE_HASH_ROUNDS,
  memCost: process.env.FIREBASE_HASH_MEM_COST,
};
const HAVE_HASH = !!(HASH.signerKey && HASH.saltSep && HASH.rounds && HASH.memCost);

// ───────────── Google auth (service account JWT, signed with node:crypto) ─────────────
const b64url = (b) => Buffer.from(b).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
async function googleToken() {
  const now = Math.floor(Date.now() / 1000);
  const unsigned = b64url(JSON.stringify({ alg: 'RS256', typ: 'JWT' })) + '.' + b64url(JSON.stringify({
    iss: sa.client_email, scope: 'https://www.googleapis.com/auth/cloud-platform',
    aud: 'https://oauth2.googleapis.com/token', iat: now, exp: now + 3600,
  }));
  const sig = crypto.createSign('RSA-SHA256').update(unsigned).sign(sa.private_key);
  const r = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: 'grant_type=' + encodeURIComponent('urn:ietf:params:oauth:grant-type:jwt-bearer') + '&assertion=' + encodeURIComponent(unsigned + '.' + b64url(sig)),
  });
  const d = await r.json();
  if (!d.access_token) throw new Error('Google auth failed: ' + JSON.stringify(d));
  return d.access_token;
}

// ───────────── Firebase readers ─────────────
async function listFirebaseUsers(tok) {
  const out = [];
  let page = '';
  do {
    const r = await fetch(`https://identitytoolkit.googleapis.com/v1/projects/${PROJECT}/accounts:batchGet?maxResults=500` + (page ? '&nextPageToken=' + encodeURIComponent(page) : ''),
      { headers: { Authorization: 'Bearer ' + tok } });
    if (!r.ok) throw new Error('Firebase user export failed: ' + r.status + ' ' + await r.text());
    const d = await r.json();
    out.push(...(d.users || []));
    page = d.nextPageToken || '';
  } while (page);
  return out;
}

function fsValue(v) {
  if ('stringValue' in v) return v.stringValue;
  if ('integerValue' in v) return Number(v.integerValue);
  if ('doubleValue' in v) return v.doubleValue;
  if ('booleanValue' in v) return v.booleanValue;
  if ('nullValue' in v) return null;
  if ('timestampValue' in v) return v.timestampValue;
  if ('referenceValue' in v) return v.referenceValue;
  if ('geoPointValue' in v) return v.geoPointValue;
  if ('bytesValue' in v) return v.bytesValue;
  if ('arrayValue' in v) return (v.arrayValue.values || []).map(fsValue);
  if ('mapValue' in v) return fsFields(v.mapValue.fields || {});
  return null;
}
const fsFields = (f) => Object.fromEntries(Object.entries(f).map(([k, v]) => [k, fsValue(v)]));

async function listCollection(tok, name) {
  const out = [];
  let page = '';
  do {
    const r = await fetch(`https://firestore.googleapis.com/v1/projects/${PROJECT}/databases/(default)/documents/${name}?pageSize=300` + (page ? '&pageToken=' + encodeURIComponent(page) : ''),
      { headers: { Authorization: 'Bearer ' + tok } });
    if (r.status === 404) return out;
    if (!r.ok) throw new Error('Firestore read ' + name + ' failed: ' + r.status + ' ' + await r.text());
    const d = await r.json();
    for (const doc of d.documents || []) out.push({ id: doc.name.split('/').pop(), ...fsFields(doc.fields || {}) });
    page = d.nextPageToken || '';
  } while (page);
  return out;
}

// ───────────── Supabase writers ─────────────
// Legacy service_role keys are JWTs and go in both headers; new sb_secret_... keys go in apikey only.
const sbHeaders = (extra) => ({ apikey: SB_KEY, ...(String(SB_KEY).startsWith('sb_') ? {} : { Authorization: 'Bearer ' + SB_KEY }), 'Content-Type': 'application/json', ...(extra || {}) });

async function listSupabaseUsers() {
  const byEmail = new Map();
  for (let page = 1; ; page++) {
    const r = await fetch(`${SB_URL}/auth/v1/admin/users?page=${page}&per_page=1000`, { headers: sbHeaders() });
    if (!r.ok) throw new Error('Supabase list users failed: ' + r.status + ' ' + await r.text());
    const d = await r.json();
    const users = d.users || [];
    users.forEach((u) => u.email && byEmail.set(u.email.toLowerCase(), u.id));
    if (users.length < 1000) break;
  }
  return byEmail;
}

// Firebase returns hash bytes as base64 (sometimes URL-safe); Supabase wants standard base64.
const stdB64 = (s) => { const t = s.replace(/-/g, '+').replace(/_/g, '/'); return t + '='.repeat((4 - (t.length % 4)) % 4); };

function fbscrypt(u) {
  if (!HAVE_HASH || !u.passwordHash || !u.salt) return null;
  return `$fbscrypt$v=1,n=${HASH.memCost},r=${HASH.rounds},p=1,ss=${stdB64(HASH.saltSep)},sk=${stdB64(HASH.signerKey)}$${stdB64(u.salt)}$${stdB64(u.passwordHash)}`;
}

async function createSupabaseUser(u) {
  const body = {
    email: u.email.toLowerCase(),
    email_confirm: true,
    user_metadata: { firebase_uid: u.localId, ...(u.displayName ? { full_name: u.displayName } : {}) },
  };
  const hash = fbscrypt(u);
  if (hash) body.password_hash = hash;
  let r = await fetch(`${SB_URL}/auth/v1/admin/users`, { method: 'POST', headers: sbHeaders(), body: JSON.stringify(body) });
  if (!r.ok && hash) {
    // If the hash is rejected, still create the account; the user resets their password once.
    console.warn(`  ! password hash rejected for ${u.email} (${r.status}); creating without password`);
    delete body.password_hash;
    r = await fetch(`${SB_URL}/auth/v1/admin/users`, { method: 'POST', headers: sbHeaders(), body: JSON.stringify(body) });
  }
  if (!r.ok) throw new Error(`create user ${u.email} failed: ${r.status} ${await r.text()}`);
  return (await r.json()).id;
}

async function upsert(table, rows, onConflict) {
  for (let i = 0; i < rows.length; i += 500) {
    const chunk = rows.slice(i, i + 500);
    const r = await fetch(`${SB_URL}/rest/v1/${table}?on_conflict=${onConflict}`, {
      method: 'POST', headers: sbHeaders({ Prefer: 'resolution=merge-duplicates,return=minimal' }), body: JSON.stringify(chunk),
    });
    if (!r.ok) throw new Error(`upsert ${table} failed: ${r.status} ${await r.text()}`);
  }
}

async function patchProfile(id, fields) {
  const r = await fetch(`${SB_URL}/rest/v1/profiles?id=eq.${id}`, { method: 'PATCH', headers: sbHeaders({ Prefer: 'return=minimal' }), body: JSON.stringify(fields) });
  if (!r.ok) throw new Error(`update profile ${id} failed: ${r.status} ${await r.text()}`);
}

// ───────────── main ─────────────
const report = { mode: DRY ? 'dry-run' : (ONLY_EMAIL ? 'only-email' : 'full'), users: {}, rows: {}, skipped: [] };
const skip = (what, why) => report.skipped.push(what + ': ' + why);

const tok = await googleToken();
console.log(`Reading Firebase project ${PROJECT}…`);
let fbUsers = (await listFirebaseUsers(tok)).filter((u) => u.email);
if (ONLY_EMAIL) fbUsers = fbUsers.filter((u) => u.email.toLowerCase() === ONLY_EMAIL);
const withPassword = fbUsers.filter((u) => u.passwordHash).length;
report.users = { firebase: fbUsers.length, withPassword, googleOnly: fbUsers.length - withPassword, passwordsCarried: HAVE_HASH };
console.log(`  ${fbUsers.length} accounts (${withPassword} with a password). Password hashes ${HAVE_HASH ? 'WILL' : 'will NOT'} be carried over.`);

const col = {};
for (const name of ['entries', 'circles', 'invites', 'feed', 'users', 'aiUsage']) {
  col[name] = await listCollection(tok, name);
  console.log(`  ${name}: ${col[name].length} documents`);
}

if (DRY) {
  report.rows = Object.fromEntries(Object.entries(col).map(([k, v]) => [k, v.length]));
  fs.writeFileSync('migration-report.json', JSON.stringify(report, null, 2));
  console.log('\nDry run only — nothing was written. Summary saved to migration-report.json');
  process.exit(0);
}

// 1. Accounts: Firebase uid -> Supabase user id
console.log('\nCreating Supabase accounts…');
const existing = await listSupabaseUsers();
const uidMap = new Map();
let created = 0;
for (const u of fbUsers) {
  const email = u.email.toLowerCase();
  let id = existing.get(email);
  if (!id) { id = await createSupabaseUser(u); created++; }
  uidMap.set(u.localId, id);
  await patchProfile(id, { legacy_firebase_uid: u.localId });
}
report.users.created = created;
report.users.alreadyExisted = fbUsers.length - created;
console.log(`  ${created} created, ${fbUsers.length - created} already existed`);
const mapUid = (x) => (x ? uidMap.get(String(x)) || null : null);

// 2. Premium flags
for (const d of col.users) {
  const id = mapUid(d.id);
  if (id && d.isPremium) await patchProfile(id, { is_premium: true });
}

// 3. Entries
const entries = [];
for (const d of col.entries) {
  const user_id = mapUid(d.uid);
  if (!user_id) { if (!ONLY_EMAIL) skip('entry ' + d.id, 'unknown uid ' + d.uid); continue; }
  const { id, uid, ...data } = d;
  entries.push({ legacy_id: id, user_id, type: d.type || 'other', dt: d.dt || null, ts: typeof d.ts === 'number' ? d.ts : null, data });
}
await upsert('entries', entries, 'legacy_id');
report.rows.entries = entries.length;
console.log(`  entries: ${entries.length}`);

// 4. Circles (one row per user)
const circles = [];
for (const d of col.circles) {
  const user_id = mapUid(d.id);
  if (!user_id) { if (!ONLY_EMAIL) skip('circle ' + d.id, 'unknown uid'); continue; }
  circles.push({
    user_id, name: d.name || null, streak: Number(d.streak) || 0,
    circles: (d.circles || []).map(mapUid).filter(Boolean),
    last_seen: typeof d.lastSeen === 'number' ? d.lastSeen : null,
    updated_at: typeof d.updatedAt === 'number' ? d.updatedAt : null,
  });
}
await upsert('circles', circles, 'user_id');
report.rows.circles = circles.length;
console.log(`  circles: ${circles.length}`);

// 5. Invites
const invites = [];
for (const d of col.invites) {
  const from_uid = mapUid(d.fromUid), to_uid = mapUid(d.toUid);
  if (!from_uid && !to_uid) { if (!ONLY_EMAIL) skip('invite ' + d.id, 'no known sender or recipient'); continue; }
  invites.push({
    legacy_id: d.id, from_uid, from_name: d.fromName || null, to_uid,
    to_email: d.toEmail ? String(d.toEmail).toLowerCase() : null,
    status: ['pending', 'accepted', 'declined'].includes(d.status) ? d.status : 'pending',
    ts: typeof d.ts === 'number' ? d.ts : null,
  });
}
await upsert('invites', invites, 'legacy_id');
report.rows.invites = invites.length;
console.log(`  invites: ${invites.length}`);

// 6. Feed
const feed = [];
for (const d of col.feed) {
  const from_uid = mapUid(d.fromUid);
  if (!from_uid) { if (!ONLY_EMAIL) skip('feed ' + d.id, 'unknown sender'); continue; }
  feed.push({
    legacy_id: d.id, type: d.type || 'post', from_uid, from_name: d.fromName || null,
    to_uid: mapUid(d.toUid), circle_id: mapUid(d.circleId), text: d.text || null, emoji: d.emoji || null,
    ts: typeof d.ts === 'number' ? d.ts : null,
  });
}
await upsert('feed', feed, 'legacy_id');
report.rows.feed = feed.length;
console.log(`  feed: ${feed.length}`);

// 7. AI usage counters
const usage = [];
for (const d of col.aiUsage) {
  let key = d.id;
  if (key.startsWith('user_')) { const id = mapUid(key.slice(5)); if (!id) continue; key = 'user_' + id; }
  else if (ONLY_EMAIL) continue;
  usage.push({ key, count: Number(d.count) || 0, month: d.month || null });
}
await upsert('ai_usage', usage, 'key');
report.rows.ai_usage = usage.length;

fs.writeFileSync('migration-report.json', JSON.stringify(report, null, 2));
console.log(`\nDone. ${report.skipped.length} item(s) skipped. Full summary in migration-report.json`);
