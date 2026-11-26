import { issueCsrf } from './qabs-csrf-fixture.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import worker from '../infrastructure/cloudflare/workers/qabs-isolated-staging-worker-staging/entrypoint.mjs';
import { sha256 } from '../infrastructure/cloudflare/workers/qabs-isolated-staging-worker-staging/auth.mjs';
import {
  EXPECTED_D1_NAME, EXPECTED_D1_UUID, EXPECTED_R2_BUCKET
} from '../infrastructure/cloudflare/workers/qabs-isolated-staging-worker-staging/manifest-guard.mjs';


class ServiceRequestD1Mock {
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
    this.auditEvents = [];
  }
  prepare(sql) {
    const db = this;
    const make = params => ({
      sql, params,
      first: () => db.first(sql, params),
      all: () => db.all(sql, params),
      run: () => db.run(sql, params)
    });
    return { ...make([]), bind(...params) { return make(params); } };
  }
  async first(sql, params) {
    if (sql.includes('FROM staging_sessions s JOIN staging_users')) {
      const userId = this.sessions.get(params[0]);
      return userId ? this.users.get(userId) : null;
    }
    if (sql.includes('FROM staging_tenant_members m JOIN staging_tenants t')) {
      return this.memberships.get(params[0]) || null;
    }
    if (sql.includes('FROM staging_requests WHERE id = ?1 AND tenant_id = ?2')) {
      const row = this.requests.get(params[0]);
      return row && row.tenant_id === params[1] ? row : null;
    }
    return null;
  }
  async all(sql, params) {
    if (sql.includes('FROM staging_user_role_grants')) return { results: [{ role: 'customer' }] };
    if (sql.includes('FROM staging_requests WHERE tenant_id = ?1 AND attempt_id = ?2')) {
      const row = [...this.requests.values()].find(item => item.tenant_id === params[0] && item.attempt_id === params[1]);
      return { results: row ? [row] : [] };
    }
    if (sql.includes('FROM staging_requests WHERE tenant_id = ?1 ORDER BY updated_at DESC')) {
      return { results: [...this.requests.values()].filter(row => row.tenant_id === params[0]) };
    }
    return { results: [] };
  }
  async run(sql, params) {
    if (sql.includes('INSERT INTO staging_requests')) {
      const [id, tenant_id, created_by, kind, payload_json, attempt_id, timestamp] = params;
      const exists = [...this.requests.values()].some(row => row.tenant_id === tenant_id && row.attempt_id === attempt_id);
      if (!exists) this.requests.set(id, {
        id, tenant_id, created_by, kind, status: 'submitted', payload_json,
        attempt_id, created_at: timestamp, updated_at: timestamp
      });
      return { meta: { changes: exists ? 0 : 1 } };
    }
    if (sql.includes('INSERT INTO staging_audit_events')) {
      this.auditEvents.push({ sql, params });
      return { meta: { changes: 1 } };
    }
    return { meta: { changes: 1 } };
  }
  async batch(statements) {
    const results = [];
    for (const statement of statements) {
      if (/^SELECT/i.test(statement.sql.trim())) results.push(await statement.all());
      else results.push(await statement.run());
    }
    return results;
  }
}

async function setup() {
  const db = new ServiceRequestD1Mock();
  for (const [userId, token] of [['user-a', 'synthetic-request-session-a'], ['user-b', 'synthetic-request-session-b']]) {
    db.sessions.set(await sha256(token), userId);
  }
  const env = {
    DB: db, DOCUMENTS_R2: {},
    QABS_STAGING_ENV: 'staging',
    QABS_STAGING_D1_UUID: EXPECTED_D1_UUID,
    QABS_STAGING_D1_NAME: EXPECTED_D1_NAME,
    QABS_STAGING_DOCUMENTS_R2_BUCKET: EXPECTED_R2_BUCKET,
    RECOVERED_FORMATION: { fetch: async () => new Response('synthetic') },
    RECOVERED_DASHBOARD: { fetch: async () => new Response('synthetic') },
    RECOVERED_COMMERCE: { fetch: async () => new Response('synthetic') }
  };
  const sessions = { a: await issueCsrf(worker, env, 'synthetic-request-session-a'), b: await issueCsrf(worker, env, 'synthetic-request-session-b') };
  const request = (user, path, method = 'GET', payload) => worker.fetch(new Request('https://staging.example.invalid' + path, {
    method,
    headers: {
      cookie: sessions[user].cookie,
      ...(method === 'GET' ? {} : {
        origin: 'https://staging.example.invalid',
        'x-csrf-token': sessions[user].csrf,
        'content-type': 'application/json'
      })
    },
    body: payload === undefined ? undefined : JSON.stringify(payload)
  }), env);
  return { db, request };
}

test('service requests are created, listed and retrieved only inside their owning tenant', async () => {
  const { db, request } = await setup();
  const payload = { company_name: 'Synthetic LLC', state: 'WY', synthetic: true };
  const created = await request('a', '/api/platform/requests', 'POST', {
    kind: 'company_formation', attempt_id: 'request-e2e-a-0001', payload
  });
  assert.equal(created.status, 201);
  const body = await created.json();
  assert.equal(body.request.status, 'submitted');
  assert.equal(body.request.tenantId, 'tenant-a');
  assert.deepEqual(body.request.payload, payload);
  assert.equal(body.replayed, false);

  const list = await request('a', '/api/platform/requests');
  assert.equal(list.status, 200);
  assert.equal((await list.json()).requests[0].id, body.request.id);

  const detail = await request('a', '/api/platform/requests/' + body.request.id);
  assert.equal(detail.status, 200);
  assert.equal((await detail.json()).request.id, body.request.id);

  const other = await request('b', '/api/platform/requests/' + body.request.id);
  assert.equal(other.status, 404);
  assert.deepEqual(await other.json(), { error: 'NOT_FOUND' });
  assert.equal(db.requests.size, 1);
  assert.equal(db.auditEvents.length, 1);
});

test('service request attempts are idempotent and reject a changed payload', async () => {
  const { db, request } = await setup();
  const payload = { company_name: 'Synthetic LLC', state: 'WY', synthetic: true };
  const send = body => request('a', '/api/platform/requests', 'POST', body);
  const first = await send({ kind: 'company_formation', attempt_id: 'request-e2e-a-0002', payload });
  const firstBody = await first.json();
  assert.equal(first.status, 201);

  const replay = await send({ kind: 'company_formation', attempt_id: 'request-e2e-a-0002', payload });
  const replayBody = await replay.json();
  assert.equal(replay.status, 200);
  assert.equal(replayBody.request.id, firstBody.request.id);
  assert.equal(replayBody.replayed, true);

  const conflict = await send({
    kind: 'company_formation', attempt_id: 'request-e2e-a-0002',
    payload: { ...payload, company_name: 'Changed LLC' }
  });
  assert.equal(conflict.status, 409);
  assert.deepEqual(await conflict.json(), { error: 'IDEMPOTENCY_CONFLICT' });
  assert.equal(db.requests.size, 1);
});
