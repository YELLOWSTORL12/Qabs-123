import test from 'node:test';
import assert from 'node:assert/strict';
import worker from '../infrastructure/cloudflare/workers/qabs-isolated-staging-worker-staging/entrypoint.mjs';
import { sha256 } from '../infrastructure/cloudflare/workers/qabs-isolated-staging-worker-staging/auth.mjs';
import {
  EXPECTED_D1_NAME, EXPECTED_D1_UUID, EXPECTED_R2_BUCKET
} from '../infrastructure/cloudflare/workers/qabs-isolated-staging-worker-staging/manifest-guard.mjs';

class RoleGrantD1Mock {
  constructor(role) {
    this.role = role;
    this.sessionUsers = new Map();
    this.user = { id: 'synthetic-role-user', email: 'role-test@example.invalid', role: 'customer' };
    this.membership = { tenant_id: 'synthetic-role-tenant', role: 'owner', name: 'Synthetic Role Tenant' };
  }
  prepare(sql) {
    const db = this;
    const make = params => ({
      first: () => db.first(sql, params),
      all: () => db.all(sql, params),
      run: () => db.run(sql, params)
    });
    return { ...make([]), bind(...params) { return make(params); } };
  }
  async first(sql, params) {
    if (sql.includes('FROM staging_sessions s JOIN staging_users')) {
      return this.sessionUsers.has(params[0]) ? this.user : null;
    }
    if (sql.includes('FROM staging_tenant_members m JOIN staging_tenants t')) {
      return this.membership;
    }
    return null;
  }
  async all(sql) {
    if (sql.includes('FROM staging_user_role_grants')) {
      return { results: [{ role: this.role }] };
    }
    if (sql.includes('FROM staging_requests r JOIN staging_users')) {
      return { results: [{
        id: 'synthetic-request', tenant_id: 'synthetic-role-tenant',
        created_by: 'synthetic-customer', kind: 'e2e_synthetic_test',
        status: 'submitted', payload_json: JSON.stringify({ synthetic: true }),
        attempt_id: 'synthetic-attempt', created_at: '2026-11-23T00:00:00.000Z',
        updated_at: '2026-11-23T00:00:00.000Z',
        customer_email: 'customer@example.invalid', tenant_name: 'Synthetic Tenant'
      }] };
    }
    if (sql.includes('FROM staging_stores s JOIN staging_tenants')) {
      return { results: [{
        id: 'synthetic-store', tenant_id: 'synthetic-role-tenant',
        name: 'Synthetic Store', slug: 'synthetic-store', status: 'draft',
        created_at: '2026-11-23T00:00:00.000Z', tenant_name: 'Synthetic Tenant'
      }] };
    }
    return { results: [] };
  }
  async run() { return { meta: { changes: 1 } }; }
  async batch(statements) {
    const results = [];
    for (const statement of statements) results.push(await statement.run());
    return results;
  }
}

async function setup(role) {
  const db = new RoleGrantD1Mock(role);
  const token = 'synthetic-role-session-' + role;
  db.sessionUsers.set(await sha256(token), db.user.id);
  const env = {
    DB: db, ARTIFACTS: {},
    QABS_STAGING_ENV: 'staging',
    QABS_STAGING_D1_UUID: EXPECTED_D1_UUID,
    QABS_STAGING_D1_NAME: EXPECTED_D1_NAME,
    QABS_STAGING_R2_BUCKET: EXPECTED_R2_BUCKET
  };
  const request = path => worker.fetch(new Request('https://staging.example.invalid' + path, {
    headers: { cookie: 'qabs_staging_session=' + token }
  }), env);
  return { request };
}

for (const role of ['admin', 'super_admin']) {
  test(role + ' grant can read global service requests and cross-tenant store review list', async () => {
    const { request } = await setup(role);
    const me = await request('/api/platform/me');
    assert.equal(me.status, 200);
    const meBody = await me.json();
    assert.equal(meBody.user.role, role);
    assert.deepEqual(meBody.user.roles, [role]);

    const requests = await request('/api/platform/admin/requests');
    assert.equal(requests.status, 200);
    assert.equal((await requests.json()).requests[0].id, 'synthetic-request');

    const stores = await request('/api/platform/admin/stores');
    assert.equal(stores.status, 200);
    assert.equal((await stores.json()).stores[0].id, 'synthetic-store');
  });
}

test('customer role and owner membership do not grant platform-wide admin access', async () => {
  const { request } = await setup('customer');
  const me = await request('/api/platform/me');
  assert.equal(me.status, 200);
  const meBody = await me.json();
  assert.equal(meBody.user.role, 'customer');
  assert.deepEqual(meBody.user.roles, ['customer']);
  assert.equal(meBody.tenant.role, 'owner');

  const requests = await request('/api/platform/admin/requests');
  assert.equal(requests.status, 403);
  assert.deepEqual(await requests.json(), { error: 'FORBIDDEN' });

  const stores = await request('/api/platform/admin/stores');
  assert.equal(stores.status, 403);
  assert.deepEqual(await stores.json(), { error: 'FORBIDDEN' });
});
