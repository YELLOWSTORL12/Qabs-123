import { issueCsrf } from './qabs-csrf-fixture.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import worker from '../infrastructure/cloudflare/workers/qabs-isolated-staging-worker-staging/entrypoint.mjs';
import { sha256 } from '../infrastructure/cloudflare/workers/qabs-isolated-staging-worker-staging/auth.mjs';
import {
  EXPECTED_D1_NAME, EXPECTED_D1_UUID, EXPECTED_R2_BUCKET
} from '../infrastructure/cloudflare/workers/qabs-isolated-staging-worker-staging/manifest-guard.mjs';

class FormationD1Mock {
  constructor() {
    this.users = new Map([
      ['user-a', { id: 'user-a', email: 'a@example.invalid', role: 'customer' }],
      ['user-b', { id: 'user-b', email: 'b@example.invalid', role: 'customer' }]
    ]);
    this.sessions = new Map();
    this.memberships = new Map([
      ['user-a', { tenant_id: 'tenant-a', role: 'owner', name: 'Tenant A' }],
      ['user-b', { tenant_id: 'tenant-b', role: 'owner', name: 'Tenant B' }]
    ]);
    this.requests = new Map();
  }
  prepare(sql) {
    const db = this;
    return {
      first: () => db.first(sql, []),
      all: () => db.all(sql, []),
      run: () => db.run(sql, []),
      bind(...params) {
        return {
          first: () => db.first(sql, params),
          all: () => db.all(sql, params),
          run: () => db.run(sql, params)
        };
      }
    };
  }
  async first(sql, params) {
    if (sql.includes('FROM staging_sessions s JOIN staging_users')) {
      const userId = this.sessions.get(params[0]);
      return userId ? this.users.get(userId) : null;
    }
    if (sql.includes('FROM staging_tenant_members m JOIN staging_tenants t')) {
      return this.memberships.get(params[0]) || null;
    }
    if (sql.includes('FROM staging_requests WHERE tenant_id = ?1 AND attempt_id = ?2')) {
      return [...this.requests.values()].find(row => row.tenant_id === params[0] && row.attempt_id === params[1]) || null;
    }
    if (sql.includes('FROM staging_requests WHERE id = ?1 AND tenant_id = ?2 AND created_by = ?3')) {
      const row = this.requests.get(params[0]);
      return row && row.tenant_id === params[1] && row.created_by === params[2] && row.kind === 'company_formation'
        ? { id: row.id, payload_json: row.payload_json, created_at: row.created_at }
        : null;
    }
    return null;
  }
  async all(sql) {
    if (sql.includes('FROM staging_user_role_grants')) return { results: [{ role: 'customer' }] };
    return { results: [] };
  }
  async run(sql, params) {
    if (sql.includes('INSERT INTO staging_requests')) {
      const [id, tenant_id, created_by, payload_json, attempt_id, created_at] = params;
      const updated_at = created_at;
      const exists = [...this.requests.values()].some(row => row.tenant_id === tenant_id && row.attempt_id === attempt_id);
      if (!exists) this.requests.set(id, { id, tenant_id, created_by, kind: 'company_formation', status: 'draft', payload_json, attempt_id, created_at, updated_at });
      return { meta: { changes: exists ? 0 : 1 } };
    }
    return { meta: { changes: 1 } };
  }
  async batch(statements) {
    const results = [];
    for (const statement of statements) results.push(await statement.run());
    return results;
  }
}

const envFor = db => ({
  DB: db,
  DOCUMENTS_R2: {},
  QABS_STAGING_ENV: 'staging',
  QABS_STAGING_D1_UUID: EXPECTED_D1_UUID,
  QABS_STAGING_D1_NAME: EXPECTED_D1_NAME,
  QABS_STAGING_DOCUMENTS_R2_BUCKET: EXPECTED_R2_BUCKET,
    RECOVERED_FORMATION: { fetch: async () => new Response('synthetic') },
    RECOVERED_DASHBOARD: { fetch: async () => new Response('synthetic') },
    RECOVERED_COMMERCE: { fetch: async () => new Response('synthetic') }
});
const selection = attempt_id => ({
  attempt_id, entity: 'LLC', state: 'WY', company_name: 'QABS TEST LLC',
  activity: 'Digital services', package: 'starter', addons: ['ein', 'operating_agreement']
});
async function cookieFor(db, userId, token) {
  db.sessions.set(await sha256(token), userId);
  return (await issueCsrf(worker, envFor(db), token)).cookie;
}

test('formation selection saves and retrieves only within the owning tenant', async () => {
  const db = new FormationD1Mock();
  const env = envFor(db);
  const cookieA = await cookieFor(db, 'user-a', 'synthetic-session-a');
  const cookieB = await cookieFor(db, 'user-b', 'synthetic-session-b');
  const attempt = '123e4567-e89b-42d3-a456-426614174000';
  const post = await worker.fetch(new Request('https://staging.example.invalid/studio/api/formation-selections', {
    method: 'POST',
    headers: { origin: 'https://staging.example.invalid', cookie: cookieA, 'x-csrf-token': cookieA.split('__Host-qabs_csrf=')[1], 'content-type': 'application/json' },
    body: JSON.stringify(selection(attempt))
  }), env);
  assert.equal(post.status, 201);
  const created = await post.json();
  assert.equal(created.status, 'draft');
  assert.equal(created.paymentConfirmed, false);
  assert.equal(created.documentsCollected, false);

  const getOwn = await worker.fetch(new Request(`https://staging.example.invalid/studio/api/formation-selections?id=${created.id}`, {
    headers: { cookie: cookieA }
  }), env);
  assert.equal(getOwn.status, 200);
  assert.equal((await getOwn.json()).selection.company_name, 'QABS TEST LLC');

  const getOther = await worker.fetch(new Request(`https://staging.example.invalid/studio/api/formation-selections?id=${created.id}`, {
    headers: { cookie: cookieB }
  }), env);
  assert.equal(getOther.status, 404);
  assert.deepEqual(await getOther.json(), { error: 'REQUEST_NOT_FOUND' });
});

test('formation selection idempotency returns the same draft and rejects payload changes', async () => {
  const db = new FormationD1Mock();
  const env = envFor(db);
  const cookie = await cookieFor(db, 'user-a', 'synthetic-session-a');
  const attempt = '223e4567-e89b-42d3-a456-426614174000';
  const send = body => worker.fetch(new Request('https://staging.example.invalid/api/formation-selections', {
    method: 'POST',
    headers: { origin: 'https://staging.example.invalid', cookie, 'x-csrf-token': cookie.split('__Host-qabs_csrf=')[1], 'content-type': 'application/json' },
    body: JSON.stringify(body)
  }), env);
  const first = await send(selection(attempt));
  const firstBody = await first.json();
  assert.equal(first.status, 201);
  const replay = await send(selection(attempt));
  const replayBody = await replay.json();
  assert.equal(replay.status, 200);
  assert.equal(replayBody.id, firstBody.id);
  assert.equal(replayBody.duplicate, true);
  const conflict = await send({ ...selection(attempt), company_name: 'DIFFERENT LLC' });
  assert.equal(conflict.status, 409);
  assert.equal((await conflict.json()).error, 'ATTEMPT_CONFLICT');
});
