import { issueCsrf } from './qabs-csrf-fixture.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import worker from '../infrastructure/cloudflare/workers/qabs-isolated-staging-worker-staging/entrypoint.mjs';
import { sha256 } from '../infrastructure/cloudflare/workers/qabs-isolated-staging-worker-staging/auth.mjs';
import {
  EXPECTED_D1_NAME, EXPECTED_D1_UUID, EXPECTED_R2_BUCKET
} from '../infrastructure/cloudflare/workers/qabs-isolated-staging-worker-staging/manifest-guard.mjs';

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
    if (sql.includes('SELECT id, tenant_id FROM staging_stores WHERE id = ?1')) {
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
    if (sql.includes('FROM staging_stores s JOIN staging_tenants')) {
      return { results: [{ id: 'store_synthetic_01', tenant_id: 'tenant-customer-a', name: 'Store A', slug: 'store-a', status: 'in_review', tenant_name: 'Tenant A' }] };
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
    DB: db, DOCUMENTS_R2: {},
    QABS_STAGING_ENV: 'staging',
    QABS_STAGING_D1_UUID: EXPECTED_D1_UUID,
    QABS_STAGING_D1_NAME: EXPECTED_D1_NAME,
    QABS_STAGING_DOCUMENTS_R2_BUCKET: EXPECTED_R2_BUCKET,
    RECOVERED_FORMATION: { fetch: async () => new Response('synthetic') },
    RECOVERED_DASHBOARD: { fetch: async () => new Response('synthetic') },
    RECOVERED_COMMERCE: { fetch: async () => new Response('synthetic') }
  };
  const { cookie, csrf } = await issueCsrf(worker, env, token);
  return { db, env, cookie, csrf };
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
    const { db, env, cookie, csrf } = await setup(role);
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

  const { db, env, cookie, csrf } = await setup('customer');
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


test('only explicit admin and super_admin grants can list and review cross-tenant stores', async () => {
  for (const role of ['admin', 'super_admin']) {
    const { db, env, cookie, csrf } = await setup(role);
    const list = await worker.fetch(new Request('https://staging.example.invalid/api/platform/admin/stores', {
      headers: { cookie }
    }), env);
    assert.equal(list.status, 200, role);
    const listed = await list.json();
    assert.equal(listed.stores[0].tenant_id, 'tenant-customer-a');

    const review = await worker.fetch(new Request('https://staging.example.invalid/api/platform/admin/stores/store_synthetic_01/status', {
      method: 'POST',
      headers: {
        origin: 'https://staging.example.invalid',
        cookie,
        'x-csrf-token': csrf,
        'content-type': 'application/json'
      },
      body: JSON.stringify({ status: 'approved' })
    }), env);
    assert.equal(review.status, 200, role);
    assert.equal((await review.json()).store.status, 'approved');
    assert.equal(db.batches.length, 1);
    assert.match(db.batches[0][0], /UPDATE staging_stores/);
    assert.match(db.batches[0][1], /INSERT INTO staging_audit_events/);
  }

  const { db, env, cookie, csrf } = await setup('customer');
  const deniedList = await worker.fetch(new Request('https://staging.example.invalid/api/platform/admin/stores', {
    headers: { cookie }
  }), env);
  assert.equal(deniedList.status, 403);
  const deniedReview = await worker.fetch(new Request('https://staging.example.invalid/api/platform/admin/stores/store_synthetic_01/status', {
    method: 'POST',
    headers: {
      origin: 'https://staging.example.invalid',
      cookie,
      'x-csrf-token': csrf,
      'content-type': 'application/json'
    },
    body: JSON.stringify({ status: 'approved' })
  }), env);
  assert.equal(deniedReview.status, 403);
  assert.equal(db.batches.length, 0);
});
