import test from 'node:test';
import assert from 'node:assert/strict';
import worker, { sessionCookie } from '../infrastructure/cloudflare/worker-template/src/index.mjs';

const ALLOWED_DRAFT_ROLES = ['owner', 'customer', 'partner', 'store_owner'];
const DENIED_DRAFT_ROLES = ['admin', 'staff', 'store_staff'];

function makeDb(role) {
  const state = { storeWrites: [], auditWrites: [], listQueries: 0 };
  const session = {
    session_id: 'synthetic-session',
    csrf_token: 'synthetic-csrf',
    expires_at: new Date(Date.now() + 60_000).toISOString(),
    id: 'synthetic-user',
    email: 'synthetic@example.test',
    display_name: 'Synthetic User',
    business_name: null,
    business_type: 'individual',
    status: 'active',
    role
  };
  const DB = {
    prepare(sql) {
      let values = [];
      return {
        bind(...args) { values = args; return this; },
        async first() {
          if (sql.includes('SELECT s.id AS session_id')) return session;
          return null;
        },
        async all() {
          if (sql.includes('FROM stores WHERE owner_user_id=?')) {
            state.listQueries += 1;
            assert.deepEqual(values, ['synthetic-user']);
            return { results: [] };
          }
          return { results: [] };
        },
        async run() {
          if (sql.includes('INSERT INTO stores')) state.storeWrites.push({ sql, values });
          if (sql.includes('INSERT INTO audit_events')) state.auditWrites.push({ sql, values });
          return { success: true };
        }
      };
    }
  };
  return { DB, state };
}

function request(path, method = 'GET', body) {
  const env = { APP_ORIGIN: 'https://preview.example.test', SESSION_COOKIE_NAME: 'qabs_preview_session' };
  const token = 'synthetic-session-token-12345678901234567890';
  const headers = {
    Origin: 'https://preview.example.test',
    Cookie: sessionCookie(token, env).split(';')[0],
    'X-CSRF-Token': 'synthetic-csrf'
  };
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  return {
    env,
    request: new Request(`https://preview.example.test/studio/api${path}`, {
      method,
      headers,
      ...(body !== undefined ? { body: JSON.stringify(body) } : {})
    })
  };
}

for (const role of ALLOWED_DRAFT_ROLES) {
  test(`canonical role ${role} can list only its own store drafts`, async () => {
    const { DB, state } = makeDb(role);
    const { request: req, env } = request('/store-drafts');
    const response = await worker.fetch(req, { ...env, DB });
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), { stores: [] });
    assert.equal(state.listQueries, 1);
  });

  test(`canonical role ${role} can create an own store draft`, async () => {
    const { DB, state } = makeDb(role);
    const { request: req, env } = request('/store-drafts', 'POST', { name: 'Synthetic Shop' });
    const response = await worker.fetch(req, { ...env, DB });
    assert.equal(response.status, 201);
    const body = await response.json();
    assert.equal(body.store.name, 'Synthetic Shop');
    assert.equal(body.store.status, 'draft');
    assert.equal(state.storeWrites.length, 1);
    assert.equal(state.storeWrites[0].values[1], 'synthetic-user');
    assert.equal(state.auditWrites.length, 1);
  });
}

for (const role of DENIED_DRAFT_ROLES) {
  test(`canonical role ${role} cannot list store drafts`, async () => {
    const { DB, state } = makeDb(role);
    const { request: req, env } = request('/store-drafts');
    const response = await worker.fetch(req, { ...env, DB });
    assert.equal(response.status, 403);
    assert.deepEqual(await response.json(), { error: 'store_draft_forbidden' });
    assert.equal(state.listQueries, 0);
    assert.equal(state.storeWrites.length, 0);
  });

  test(`canonical role ${role} cannot create store drafts`, async () => {
    const { DB, state } = makeDb(role);
    const { request: req, env } = request('/store-drafts', 'POST', { name: 'Forbidden Shop' });
    const response = await worker.fetch(req, { ...env, DB });
    assert.equal(response.status, 403);
    assert.deepEqual(await response.json(), { error: 'store_draft_forbidden' });
    assert.equal(state.storeWrites.length, 0);
    assert.equal(state.auditWrites.length, 0);
  });
}
