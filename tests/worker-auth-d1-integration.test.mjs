// @ts-nocheck — runtime-only Node APIs (node:sqlite, node:fs) exercised via `node --test`.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

// Real D1-backed integration tests for the isolated preview authentication Worker.
//
// These tests exercise the actual Worker fetch handler end-to-end against a real
// SQLite engine (node:sqlite) seeded from the repository's canonical D1 migrations.
// They are self-skipping when node:sqlite is unavailable (for example on Node < 22.5)
// so the rest of the suite still runs. No network, no customer data, no production
// binding is touched: every test builds a throwaway in-memory database.

let DatabaseSync = null;
try {
  ({ DatabaseSync } = await import('node:sqlite'));
} catch {
  DatabaseSync = null;
}
const skip = DatabaseSync ? false : 'node:sqlite unavailable (requires Node >= 22.5)';

import worker, { hashPassword } from '../infrastructure/cloudflare/worker-template/src/index.mjs';

const MIGRATIONS = [
  new URL('../migrations/0001_qabs_core.sql', import.meta.url),
  new URL('../migrations/0002_auth_action_tokens.sql', import.meta.url),
];
const ORIGIN = 'https://preview.example.test';
const PASSWORD = 'a-strong-test-password';

// Minimal D1-compatible adapter over node:sqlite: the Worker only uses
// prepare().bind().first()/run()/all(), matching Cloudflare's D1 surface.
function createD1(db) {
  return {
    prepare(sql) {
      return {
        _args: [],
        bind(...args) { this._args = args; return this; },
        async first() { return db.prepare(sql).get(...this._args) ?? null; },
        async run() { db.prepare(sql).run(...this._args); return { success: true }; },
        async all() { return { results: db.prepare(sql).all(...this._args) }; },
      };
    },
  };
}

async function freshEnv() {
  const db = new DatabaseSync(':memory:');
  for (const file of MIGRATIONS) db.exec(readFileSync(file, 'utf8'));
  const env = { APP_ORIGIN: ORIGIN, SESSION_COOKIE_NAME: 'qabs_preview_session', DB: createD1(db) };
  async function seedUser(email, role) {
    const id = crypto.randomUUID();
    const now = new Date().toISOString();
    db.prepare(
      'INSERT INTO users(id,email,password_hash,display_name,business_type,status,email_verified_at,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?)'
    ).run(id, email, await hashPassword(PASSWORD), `${role} user`, 'individual', 'active', now, now, now);
    db.prepare('INSERT INTO user_roles(user_id,role_id) VALUES(?,?)').run(id, `role_${role}`);
    return id;
  }
  return { db, env, seedUser };
}

function request(path, { method = 'GET', body, cookie, csrf, origin } = {}) {
  const headers = {};
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  if (cookie) headers.Cookie = cookie;
  if (csrf) headers['X-CSRF-Token'] = csrf;
  if (origin !== null) headers.Origin = origin || ORIGIN;
  return new Request(`${ORIGIN}/studio/api${path}`, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
}
function sessionCookieFrom(response) {
  return (response.headers.get('Set-Cookie') || '').split(';')[0];
}
async function signIn(env, email) {
  const login = await worker.fetch(request('/auth/login', { method: 'POST', body: { email, password: PASSWORD } }), env);
  assert.equal(login.status, 200);
  const cookie = sessionCookieFrom(login);
  const me = await (await worker.fetch(request('/me', { cookie }), env)).json();
  return { cookie, csrf: me.csrfToken, profile: me };
}

test('login rejects a wrong password and issues a session for the correct one', { skip }, async () => {
  const { env, seedUser } = await freshEnv();
  await seedUser('customer@example.test', 'customer');

  const wrong = await worker.fetch(request('/auth/login', { method: 'POST', body: { email: 'customer@example.test', password: 'wrong-password' } }), env);
  assert.equal(wrong.status, 401);

  const ok = await worker.fetch(request('/auth/login', { method: 'POST', body: { email: 'customer@example.test', password: PASSWORD } }), env);
  assert.equal(ok.status, 200);
  const cookie = sessionCookieFrom(ok);
  assert.match(cookie, /^qabs_preview_session=/);
});

test('/me returns the authenticated profile with role and a CSRF token', { skip }, async () => {
  const { env, seedUser } = await freshEnv();
  await seedUser('customer@example.test', 'customer');
  const { profile } = await signIn(env, 'customer@example.test');
  assert.equal(profile.email, 'customer@example.test');
  assert.equal(profile.role, 'customer');
  assert.equal(typeof profile.csrfToken, 'string');
  assert.ok(profile.csrfToken.length >= 24);
});

test('store draft mutations require the session CSRF token and an allowed origin', { skip }, async () => {
  const { env, seedUser } = await freshEnv();
  await seedUser('customer@example.test', 'customer');
  const { cookie, csrf } = await signIn(env, 'customer@example.test');

  const noCsrf = await worker.fetch(request('/store-drafts', { method: 'POST', cookie, body: { name: 'No CSRF Store' } }), env);
  assert.equal(noCsrf.status, 403);

  const crossOrigin = await worker.fetch(request('/store-drafts', { method: 'POST', cookie, csrf, origin: 'https://attacker.example.test', body: { name: 'Cross Origin' } }), env);
  assert.equal(crossOrigin.status, 403);

  const ok = await worker.fetch(request('/store-drafts', { method: 'POST', cookie, csrf, body: { name: 'My Shop' } }), env);
  assert.equal(ok.status, 201);
});

test('a customer only sees and edits their own store drafts (tenant isolation)', { skip }, async () => {
  const { env, seedUser } = await freshEnv();
  await seedUser('owner@example.test', 'customer');
  await seedUser('intruder@example.test', 'customer');

  const owner = await signIn(env, 'owner@example.test');
  const created = await (await worker.fetch(request('/store-drafts', { method: 'POST', cookie: owner.cookie, csrf: owner.csrf, body: { name: 'Owned Shop' } }), env)).json();
  const storeId = created.store.id;

  const intruder = await signIn(env, 'intruder@example.test');
  const intruderList = await (await worker.fetch(request('/store-drafts', { cookie: intruder.cookie }), env)).json();
  assert.equal(intruderList.stores.length, 0);

  const hijack = await worker.fetch(request(`/store-drafts/${storeId}`, { method: 'PATCH', cookie: intruder.cookie, csrf: intruder.csrf, body: { name: 'Hijacked' } }), env);
  assert.equal(hijack.status, 404);

  const ownerList = await (await worker.fetch(request('/store-drafts', { cookie: owner.cookie }), env)).json();
  assert.equal(ownerList.stores.length, 1);
});

test('store draft lifecycle advances from draft to submitted for the owner', { skip }, async () => {
  const { env, seedUser } = await freshEnv();
  await seedUser('customer@example.test', 'customer');
  const { cookie, csrf } = await signIn(env, 'customer@example.test');
  const created = await (await worker.fetch(request('/store-drafts', { method: 'POST', cookie, csrf, body: { name: 'Lifecycle Shop' } }), env)).json();
  const storeId = created.store.id;

  const submit = await worker.fetch(request(`/store-drafts/${storeId}/submit`, { method: 'POST', cookie, csrf, body: {} }), env);
  assert.equal(submit.status, 200);
  assert.equal((await submit.json()).store.status, 'submitted');
});

test('only owner/admin reviewers can act on the submitted store review route', { skip }, async () => {
  const { env, seedUser } = await freshEnv();
  await seedUser('customer@example.test', 'customer');
  await seedUser('admin@example.test', 'admin');

  const customer = await signIn(env, 'customer@example.test');
  const created = await (await worker.fetch(request('/store-drafts', { method: 'POST', cookie: customer.cookie, csrf: customer.csrf, body: { name: 'Review Shop' } }), env)).json();
  const storeId = created.store.id;
  await worker.fetch(request(`/store-drafts/${storeId}/submit`, { method: 'POST', cookie: customer.cookie, csrf: customer.csrf, body: {} }), env);

  // A customer must not reach the admin review route.
  const forbidden = await worker.fetch(request(`/admin/store-drafts/${storeId}/review`, { method: 'POST', cookie: customer.cookie, csrf: customer.csrf, body: { action: 'suspend', note: 'nope' } }), env);
  assert.equal(forbidden.status, 403);

  // An admin approves it. This route depends on the corrected review-path regex.
  const admin = await signIn(env, 'admin@example.test');
  const approve = await worker.fetch(request(`/admin/store-drafts/${storeId}/review`, { method: 'POST', cookie: admin.cookie, csrf: admin.csrf, body: { action: 'approve' } }), env);
  assert.equal(approve.status, 200);
  assert.equal((await approve.json()).store.status, 'approved');
});

test('repeated failed logins are rate limited with HTTP 429', { skip }, async () => {
  const { env, seedUser } = await freshEnv();
  await seedUser('customer@example.test', 'customer');
  let last;
  for (let attempt = 0; attempt < 12; attempt++) {
    last = await worker.fetch(request('/auth/login', { method: 'POST', body: { email: 'customer@example.test', password: 'wrong-password' } }), env);
  }
  assert.equal(last.status, 429);
  assert.equal((await last.json()).error, 'too_many_attempts');
});

test('session routes record an audit event on successful login', { skip }, async () => {
  const { db, env, seedUser } = await freshEnv();
  await seedUser('customer@example.test', 'customer');
  await signIn(env, 'customer@example.test');
  const row = db.prepare("SELECT COUNT(*) AS n FROM audit_events WHERE action='auth.login' AND outcome='success'").get();
  assert.equal(Number(row.n), 1);
});
