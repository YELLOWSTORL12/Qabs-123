import test from 'node:test';
import assert from 'node:assert/strict';
import worker from '../infrastructure/cloudflare/workers/qabs-isolated-staging-worker-staging/entrypoint.mjs';
import { sha256 } from '../infrastructure/cloudflare/workers/qabs-isolated-staging-worker-staging/auth.mjs';
import {
  EXPECTED_D1_NAME, EXPECTED_D1_UUID, EXPECTED_R2_BUCKET
} from '../infrastructure/cloudflare/workers/qabs-isolated-staging-worker-staging/manifest-guard.mjs';

const csrf = '123e4567-e89b-42d3-a456-426614174000';
const requestRow = {
  id: 'req_synthetic_01', tenant_id: 'tenant-customer-a', created_by: 'customer-a',
  kind: 'company_formation', status: 'submitted',
  payload_json: JSON.stringify({ service: 'formation' }), attempt_id: 'attempt-synthetic-001',
  created_at: '2026-11-24T00:00:00.000Z', updated_at: '2026-11-24T00:00:00.000Z',
  customer_email: 'customer-a@example.invalid', tenant_name: 'Tenant A'
};

class PlatformAdminD1Mock {
  constructor(role) {
    this.role = role;
    this.user = { id: 'user-' + role, email: role + '@example.invalid', role: 'customer' };
    this.sessions = new Map();
    this.batches = [];
  }
  prepare(sql) {
    const db = this;
    const make = params => ({
      first: () => db.first(sql, params),
      all: () => db.all(sql, params),
      run: () => db.run(sql, params)
    });
    return { sql, ...make([]), bind(...params) { return { sql, ...make(params) }; } };
  }
  async first(sql, params) {
    if (sql.includes('FROM staging_sessions s JOIN staging_users')) {
      return this.sessions.has(params[0]) ? this.user : null;
    }
    if (sql.includes('FROM staging_tenant_members m JOIN staging_tenants t')) {
      return { tenant_id: 'tenant-' + this.user.id, role: 'owner', name: 'Synthetic Tenant' };
    }
    if (sql.includes('SELECT id, tenant_id FROM staging_requests WHERE id = ?1')) {
      return { id: params[0], tenant_id: 'tenant-customer-a' };
    }
    return null;
  }
  async all(sql) {
    if (sql.includes('FROM staging_user_role_grants')) {
      return { results: [{ role: this.role }] };
    }
    if (sql.includes('FROM staging_requests r JOIN staging_users')) {
      return { results: [{ ...requestRow }] };
    }
    return { results: [] };
  }
  async run(sql, params) {
    return { meta: { changes: 1 }, sql, params };
  }
  async batch(statements) {
    this.batches.push(statements.map(statement => statement.sql || ''));
    const results = [];
    for (const statement of statements) results.push(await statement.run());
    return results;
  }
}

async function setup(role) {
  const db = new PlatformAdminD1Mock(role);
  const token = 'synthetic-session-' + role;
  db.sessions.set(await sha256(token), db.user.id);
  const env = {
    DB: db, ARTIFACTS: {},
    QABS_STAGING_ENV: 'staging',
    QABS_STAGING_D1_UUID: EXPECTED_D1_UUID,
    QABS_STAGING_D1_NAME: EXPECTED_D1_NAME,
    QABS_STAGING_R2_BUCKET: EXPECTED_R2_BUCKET
  };
  const cookie = `qabs_staging_session=${token}; __Host-qabs_csrf=${csrf}`;
  return { db, env, cookie };
}

test('only explicit admin and super_admin grants can list platform-wide service requests', async () => {
  for (const role of ['admin', 'super_admin']) {
    const { env, cookie } = await setup(role);
    const response = await worker.fetch(new Request('https://staging.example.invalid/api/platform/admin/requests', {
      headers: { cookie }
    }), env);
    assert.equal(response.status, 200, role);
    const body = await response.json();
    assert.equal(body.requests.length, 1);
    assert.equal(body.requests[0].customerEmail, 'customer-a@example.invalid');
    assert.equal(body.requests[0].tenantName, 'Tenant A');
  }

  const { env, cookie } = await setup('customer');
  const denied = await worker.fetch(new Request('https://staging.example.invalid/api/platform/admin/requests', {
    headers: { cookie }
  }), env);
  assert.equal(denied.status, 403);
  assert.deepEqual(await denied.json(), { error: 'FORBIDDEN' });
});

test('admin and super_admin can update global request status with an atomic audit batch', async () => {
  for (const role of ['admin', 'super_admin']) {
    const { db, env, cookie } = await setup(role);
    const response = await worker.fetch(new Request('https://staging.example.invalid/api/platform/admin/requests/req_synthetic_01/status', {
      method: 'POST',
      headers: {
        origin: 'https://staging.example.invalid',
        cookie,
        'x-csrf-token': csrf,
        'content-type': 'application/json'
      },
      body: JSON.stringify({ status: 'approved' })
    }), env);
    assert.equal(response.status, 200, role);
    const body = await response.json();
    assert.equal(body.request.status, 'approved');
    assert.equal(db.batches.length, 1);
    assert.match(db.batches[0][0], /UPDATE staging_requests/);
    assert.match(db.batches[0][1], /INSERT INTO staging_audit_events/);
  }

  const { db, env, cookie } = await setup('customer');
  const denied = await worker.fetch(new Request('https://staging.example.invalid/api/platform/admin/requests/req_synthetic_01/status', {
    method: 'POST',
    headers: {
      origin: 'https://staging.example.invalid',
      cookie,
      'x-csrf-token': csrf,
      'content-type': 'application/json'
    },
    body: JSON.stringify({ status: 'approved' })
  }), env);
  assert.equal(denied.status, 403);
  assert.deepEqual(await denied.json(), { error: 'FORBIDDEN' });
  assert.equal(db.batches.length, 0);
});
