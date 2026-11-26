import { issueCsrf } from './qabs-csrf-fixture.mjs';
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
    this.targetUser = { id: 'synthetic-target-user', email: 'target@example.invalid' };
    this.membership = { tenant_id: 'synthetic-role-tenant', role: 'owner', name: 'Synthetic Role Tenant' };
    this.grants = [];
    this.auditEvents = [];
    this.store = { id: 'synthetic-store', tenant_id: 'synthetic-role-tenant', status: 'draft' };
    this.requestRow = { id: 'synthetic-request', tenant_id: 'synthetic-role-tenant', status: 'submitted' };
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
    if (sql.includes('SELECT id, email FROM staging_users WHERE id = ?1')) {
      return params[0] === this.targetUser.id ? this.targetUser : null;
    }
    if (sql.includes('SELECT id, tenant_id FROM staging_stores WHERE id = ?1')) {
      return params[0] === this.store.id ? this.store : null;
    }
    if (sql.includes('SELECT id, tenant_id FROM staging_requests WHERE id = ?1')) {
      return params[0] === this.requestRow.id ? this.requestRow : null;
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
  async run(sql, params) {
    if (sql.includes('UPDATE staging_stores SET status = ?1 WHERE id = ?2 AND tenant_id = ?3')) {
      if (this.store.id === params[1] && this.store.tenant_id === params[2]) this.store.status = params[0];
    } else if (sql.includes('UPDATE staging_requests SET status = ?1, updated_at = ?2 WHERE id = ?3 AND tenant_id = ?4')) {
      if (this.requestRow.id === params[2] && this.requestRow.tenant_id === params[3]) this.requestRow.status = params[0];
    } else if (sql.includes('INSERT INTO staging_user_role_grants')) {
      this.grants.push({ grant_id: params[0], user_id: params[1], role: params[2], granted_by: params[3], reason: params[5] });
    } else if (sql.includes('INSERT INTO staging_audit_events')) {
      this.auditEvents.push({ sql, params });
    }
    return { meta: { changes: 1 } };
  }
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
    DB: db, DOCUMENTS_R2: {},
    QABS_STAGING_ENV: 'staging',
    QABS_STAGING_D1_UUID: EXPECTED_D1_UUID,
    QABS_STAGING_D1_NAME: EXPECTED_D1_NAME,
    QABS_STAGING_DOCUMENTS_R2_BUCKET: EXPECTED_R2_BUCKET,
    RECOVERED_FORMATION: { fetch: async () => new Response('synthetic') },
    RECOVERED_DASHBOARD: { fetch: async () => new Response('synthetic') },
    RECOVERED_COMMERCE: { fetch: async () => new Response('synthetic') }
  };
  const session = await issueCsrf(worker, env, token);
  const request = (path, method = 'GET', payload) => worker.fetch(new Request('https://staging.example.invalid' + path, {
    method,
    headers: {
      cookie: session.cookie,
      ...(method === 'GET' ? {} : {
        origin: 'https://staging.example.invalid',
        'x-csrf-token': session.csrf,
        'content-type': 'application/json'
      })
    },
    body: payload === undefined ? undefined : JSON.stringify(payload)
  }), env);
  return { db, request };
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

test('only super_admin can grant platform roles; admin cannot grant and self-grant is forbidden', async () => {
  const admin = await setup('admin');
  const adminAttempt = await admin.request('/api/platform/admin/users/synthetic-target-user/roles', 'POST', {
    role: 'admin', reason: 'synthetic runtime permission test'
  });
  assert.equal(adminAttempt.status, 403);
  assert.deepEqual(await adminAttempt.json(), { error: 'FORBIDDEN' });
  assert.equal(admin.db.grants.length, 0);

  const superAdmin = await setup('super_admin');
  const granted = await superAdmin.request('/api/platform/admin/users/synthetic-target-user/roles', 'POST', {
    role: 'admin', reason: 'synthetic runtime permission test'
  });
  assert.equal(granted.status, 201);
  const grantBody = await granted.json();
  assert.equal(grantBody.grant.role, 'admin');
  assert.equal(superAdmin.db.grants.length, 1);
  assert.equal(superAdmin.db.grants[0].granted_by, 'synthetic-role-user');
  assert.equal(superAdmin.db.auditEvents.length, 1);

  const selfGrant = await superAdmin.request('/api/platform/admin/users/synthetic-role-user/roles', 'POST', {
    role: 'super_admin', reason: 'self grant must be blocked'
  });
  assert.equal(selfGrant.status, 403);
  assert.deepEqual(await selfGrant.json(), { error: 'SELF_ROLE_CHANGE_FORBIDDEN' });
  assert.equal(superAdmin.db.grants.length, 1);
});

test('admin and super_admin can review store status; customer cannot change it', async () => {
  for (const role of ['admin', 'super_admin']) {
    const actor = await setup(role);
    const response = await actor.request('/api/platform/admin/stores/synthetic-store/status', 'POST', { status: 'approved' });
    assert.equal(response.status, 200);
    const body = await response.json();
    assert.equal(body.store.id, 'synthetic-store');
    assert.equal(body.store.status, 'approved');
    assert.equal(actor.db.store.status, 'approved');
    assert.equal(actor.db.auditEvents.length, 1);
  }

  const customer = await setup('customer');
  const denied = await customer.request('/api/platform/admin/stores/synthetic-store/status', 'POST', { status: 'approved' });
  assert.equal(denied.status, 403);
  assert.deepEqual(await denied.json(), { error: 'FORBIDDEN' });
  assert.equal(customer.db.store.status, 'draft');
  assert.equal(customer.db.auditEvents.length, 0);
});

test('admin and super_admin can update service request status with audit; customer cannot', async () => {
  for (const role of ['admin', 'super_admin']) {
    const actor = await setup(role);
    const response = await actor.request('/api/platform/admin/requests/synthetic-request/status', 'POST', { status: 'approved' });
    assert.equal(response.status, 200);
    const body = await response.json();
    assert.equal(body.request.id, 'synthetic-request');
    assert.equal(body.request.status, 'approved');
    assert.equal(actor.db.requestRow.status, 'approved');
    assert.equal(actor.db.auditEvents.length, 1);
  }

  const customer = await setup('customer');
  const denied = await customer.request('/api/platform/admin/requests/synthetic-request/status', 'POST', { status: 'approved' });
  assert.equal(denied.status, 403);
  assert.deepEqual(await denied.json(), { error: 'FORBIDDEN' });
  assert.equal(customer.db.requestRow.status, 'submitted');
  assert.equal(customer.db.auditEvents.length, 0);
});
