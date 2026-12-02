import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import worker from '../infrastructure/cloudflare/workers/qabs-digital-portal-staging/worker.mjs';

const token = 'a'.repeat(64);
const tokenHash = createHash('sha256').update(token).digest('hex');
const owner = {
  hash: tokenHash,
  csrf: 'preview-csrf-token',
  expires_at: Math.floor(Date.now() / 1000) + 3600,
  id: 'preview-owner-1',
  email: 'owner@example.test',
  role: 'owner',
  email_verified: 1
};

function makeDb({ drafts = [], existingAttempt = null } = {}) {
  const state = { listOwner: null, inserted: [], rateChecks: 0 };
  const DB = {
    prepare(sql) {
      let values = [];
      return {
        bind(...args) { values = args; return this; },
        async first() {
          if (sql.includes('SELECT s.hash,s.csrf,s.expires_at,u.id,u.email,u.role,u.email_verified FROM sessions')) {
            return values[0] === tokenHash ? owner : null;
          }
          if (sql.includes('SELECT enabled,version FROM account_mfa')) return null;
          if (sql.includes('INSERT INTO rate_limits')) {
            state.rateChecks += 1;
            return { count: 1 };
          }
          if (sql.includes('SELECT id,payload_hash FROM store_drafts WHERE owner_id=? AND attempt_id=?')) {
            return existingAttempt;
          }
          return null;
        },
        async all() {
          if (sql.includes('FROM store_drafts')) {
            state.listOwner = values[0];
            assert.match(sql, /WHERE (?:d\.)?owner_id=\?/);
            return { results: drafts };
          }
          return { results: [] };
        },
        async run() {
          if (sql.includes('INSERT INTO store_drafts')) state.inserted.push({ sql, values });
          return { success: true, meta: { changes: 1 } };
        }
      };
    }
  };
  return { DB, state };
}

function request(path, { method = 'GET', body, csrf = true } = {}) {
  const headers = { Cookie: '__Host-qdp_session=' + token };
  if (method !== 'GET' && method !== 'HEAD') {
    headers.Origin = 'https://preview.qabs1.store';
    if (csrf) headers['X-CSRF-Token'] = owner.csrf;
  }
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  return new Request('https://preview.qabs1.store/studio' + path, {
    method,
    headers,
    ...(body !== undefined ? { body: JSON.stringify(body) } : {})
  });
}

const env = DB => ({
  APP_ORIGIN: 'https://preview.qabs1.store',
  APP_BASEPATH: '/studio',
  CONSOLE_ENABLED: 'true',
  PROJECTS_ENABLED: 'true',
  WORKSPACE_STORES_ENABLED: 'true',
  REGISTRATION_ENABLED: 'false',
  EMAIL_LOGIN_ENABLED: 'false',
  GOOGLE_LOGIN_ENABLED: 'false',
  DB
});

test('deployed Studio Worker lists only authenticated owner drafts using the actual drafts response contract', async () => {
  const row = {
    id: '550e8400-e29b-41d4-a716-446655440000',
    template_key: 'classic-store',
    name: 'Owner Preview Shop',
    status: 'draft',
    created_at: '2026-12-02T00:00:00.000Z',
    content_config: JSON.stringify({ slug: 'owner-preview-shop' })
  };
  const { DB, state } = makeDb({ drafts: [row] });
  const response = await worker.fetch(request('/api/store-drafts'), env(DB));
  assert.equal(response.status, 200);
  const payload = await response.json();
  const { content_config, ...draft } = row;
  assert.deepEqual(payload.drafts, [{ ...draft, slug: 'owner-preview-shop' }]);
  assert.equal(payload.drafts[0].content_config, undefined);
  assert.equal(payload.published, false);
  assert.equal(state.listOwner, owner.id);
});

test('deployed Studio Worker accepts the client template and idempotency fields for draft creation', async () => {
  const { DB, state } = makeDb();
  const response = await worker.fetch(request('/api/store-drafts', {
    method: 'POST',
    body: {
      name: 'Owner Preview Shop',
      template_key: 'classic-store',
      attempt_id: '11111111-1111-4111-8111-111111111111'
    }
  }), env(DB));
  assert.equal(response.status, 201);
  const payload = await response.json();
  assert.equal(payload.status, 'draft');
  assert.equal(payload.published, false);
  assert.match(payload.id, /^[a-f0-9-]{36}$/);
  assert.equal(state.rateChecks, 1);
  assert.equal(state.inserted.length, 1);
  assert.equal(state.inserted[0].values[1], owner.id);
  assert.equal(state.inserted[0].values[2], '11111111-1111-4111-8111-111111111111');
  assert.equal(state.inserted[0].values[3], 'classic-store');
  assert.equal(state.inserted[0].values[4], 'Owner Preview Shop');
});

test('deployed Studio Worker blocks draft mutations without the authenticated CSRF token', async () => {
  const { DB, state } = makeDb();
  const response = await worker.fetch(request('/api/store-drafts', {
    method: 'POST',
    csrf: false,
    body: {
      name: 'Owner Preview Shop',
      template_key: 'classic-store',
      attempt_id: '11111111-1111-4111-8111-111111111111'
    }
  }), env(DB));
  assert.equal(response.status, 403);
  assert.deepEqual(await response.json(), { error: 'csrf_rejected' });
  assert.equal(state.rateChecks, 0);
  assert.equal(state.inserted.length, 0);
});
