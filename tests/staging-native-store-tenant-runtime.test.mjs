import { issueCsrf } from './qabs-csrf-fixture.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import worker from '../infrastructure/cloudflare/workers/qabs-isolated-staging-worker-staging/entrypoint.mjs';
import { sha256 } from '../infrastructure/cloudflare/workers/qabs-isolated-staging-worker-staging/auth.mjs';
import {
  EXPECTED_D1_NAME, EXPECTED_D1_UUID, EXPECTED_R2_BUCKET
} from '../infrastructure/cloudflare/workers/qabs-isolated-staging-worker-staging/manifest-guard.mjs';


class NativeCommerceD1Mock {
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
    this.stores = new Map([
      ['store-a', { id: 'store-a', tenant_id: 'tenant-a' }],
      ['store-b', { id: 'store-b', tenant_id: 'tenant-b' }]
    ]);
    this.products = [
      { id: 'product-a', tenant_id: 'tenant-a', store_id: 'store-a', title: 'Product A', description: '', status: 'draft', revision: 1 },
      { id: 'product-b', tenant_id: 'tenant-b', store_id: 'store-b', title: 'Product B', description: '', status: 'draft', revision: 1 }
    ];
    this.orders = [];
    this.idempotency = new Map();
    this.batches = [];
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
    if (sql.includes('SELECT id FROM staging_stores WHERE id=?1 AND tenant_id=?2')) {
      const store = this.stores.get(params[0]);
      return store && store.tenant_id === params[1] && params[2] === 'user-' + store.id.slice(-1) ? { id: store.id } : null;
    }
    if (sql.includes('SELECT operation,response_json FROM native_store_idempotency')) {
      return this.idempotency.get(params[1]) || null;
    }
    return null;
  }
  async all(sql, params) {
    if (sql.includes('FROM staging_user_role_grants')) return { results: [{ role: 'customer' }] };
    if (sql.includes('FROM native_store_products WHERE tenant_id=?1 AND store_id=?2')) {
      return { results: this.products.filter(row => row.tenant_id === params[0] && row.store_id === params[1]) };
    }
    if (sql.includes('FROM native_store_orders WHERE tenant_id=?1 AND store_id=?2')) {
      return { results: this.orders.filter(row => row.tenant_id === params[0] && row.store_id === params[1]) };
    }
    return { results: [] };
  }
  async run(sql, params) {
    if (sql.includes('INSERT INTO native_store_products')) {
      const [id, tenant_id, store_id, title, description, timestamp] = params;
      this.products.push({ id, tenant_id, store_id, title, description, status: 'draft', revision: 1, created_at: timestamp, updated_at: timestamp });
    }
    if (sql.includes('INSERT INTO native_store_orders')) {
      const [id, tenant_id, store_id, total_cents, currency, timestamp] = params;
      this.orders.push({ id, tenant_id, store_id, status: 'pending', payment_status: 'unpaid', total_cents, currency, revision: 1, created_at: timestamp, updated_at: timestamp });
    }
    if (sql.includes('INSERT INTO native_store_idempotency')) {
      this.idempotency.set(params[1], { operation: params[2], response_json: params[3] });
    }
    return { meta: { changes: 1 }, sql, params };
  }
  async batch(statements) {
    this.batches.push(statements.map(statement => statement.sql));
    const results = [];
    for (const statement of statements) results.push(await statement.run());
    return results;
  }
}

async function setup() {
  const db = new NativeCommerceD1Mock();
  for (const [userId, token] of [['user-a', 'synthetic-session-a'], ['user-b', 'synthetic-session-b']]) {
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
  const sessions = { a: await issueCsrf(worker, env, 'synthetic-session-a'), b: await issueCsrf(worker, env, 'synthetic-session-b') };
  const cookie = user => sessions[user].cookie;
  const csrf = user => sessions[user].csrf;
  return { db, env, cookie, csrf };
}

test('native store product reads are isolated by tenant and store', async () => {
  const { env, cookie } = await setup();
  const own = await worker.fetch(new Request('https://staging.example.invalid/api/native-commerce/stores/store-a/products', {
    headers: { cookie: cookie('a') }
  }), env);
  assert.equal(own.status, 200);
  assert.deepEqual((await own.json()).products.map(product => product.id), ['product-a']);

  const crossTenant = await worker.fetch(new Request('https://staging.example.invalid/api/native-commerce/stores/store-a/products', {
    headers: { cookie: cookie('b') }
  }), env);
  assert.equal(crossTenant.status, 404);
  assert.deepEqual(await crossTenant.json(), { error: 'NOT_FOUND' });
});

test('native store product writes reject another tenant and accept an owner in their own store', async () => {
  const { db, env, cookie, csrf } = await setup();
  const payload = { title: 'Synthetic Product', description: 'No real listing' };
  const crossTenant = await worker.fetch(new Request('https://staging.example.invalid/api/native-commerce/stores/store-a/products', {
    method: 'POST',
    headers: {
      origin: 'https://staging.example.invalid', cookie: cookie('b'),
      'x-csrf-token': csrf('b'), 'idempotency-key': 'tenant-b-cross-store-write',
      'content-type': 'application/json'
    },
    body: JSON.stringify(payload)
  }), env);
  assert.equal(crossTenant.status, 404);
  assert.equal(db.batches.length, 0);

  const own = await worker.fetch(new Request('https://staging.example.invalid/api/native-commerce/stores/store-b/products', {
    method: 'POST',
    headers: {
      origin: 'https://staging.example.invalid', cookie: cookie('b'),
      'x-csrf-token': csrf('b'), 'idempotency-key': 'tenant-b-own-store-write',
      'content-type': 'application/json'
    },
    body: JSON.stringify(payload)
  }), env);
  assert.equal(own.status, 201);
  const body = await own.json();
  assert.equal(body.product.title, 'Synthetic Product');
  assert.equal(db.products.find(row => row.id === body.product.id).tenant_id, 'tenant-b');
  assert.equal(db.products.find(row => row.id === body.product.id).store_id, 'store-b');
  assert.equal(db.batches.length, 1);
});

test('native store orders are created unpaid and remain isolated by tenant and store', async () => {
  const { db, env, cookie, csrf } = await setup();
  const csrfHeaders = user => ({
    origin: 'https://staging.example.invalid',
    cookie: cookie(user),
    'x-csrf-token': csrf(user),
    'content-type': 'application/json'
  });
  const own = await worker.fetch(new Request('https://staging.example.invalid/api/native-commerce/stores/store-a/orders', {
    method: 'POST',
    headers: csrfHeaders('a'),
    body: JSON.stringify({ total_cents: 100, currency: 'USD' })
  }), env);
  assert.equal(own.status, 201);
  const body = await own.json();
  assert.equal(body.order.status, 'pending');
  assert.equal(body.order.payment_status, 'unpaid');
  assert.equal(body.order.total_cents, 100);
  assert.equal(body.paymentsEnabled, false);
  assert.equal(db.orders.length, 1);
  assert.equal(db.orders[0].tenant_id, 'tenant-a');
  assert.equal(db.orders[0].store_id, 'store-a');

  const ownRead = await worker.fetch(new Request('https://staging.example.invalid/api/native-commerce/stores/store-a/orders', {
    headers: { cookie: cookie('a') }
  }), env);
  assert.equal(ownRead.status, 200);
  assert.deepEqual((await ownRead.json()).orders.map(order => order.id), [body.order.id]);

  const crossRead = await worker.fetch(new Request('https://staging.example.invalid/api/native-commerce/stores/store-a/orders', {
    headers: { cookie: cookie('b') }
  }), env);
  assert.equal(crossRead.status, 404);

  const crossWrite = await worker.fetch(new Request('https://staging.example.invalid/api/native-commerce/stores/store-a/orders', {
    method: 'POST',
    headers: csrfHeaders('b'),
    body: JSON.stringify({ total_cents: 1, currency: 'USD' })
  }), env);
  assert.equal(crossWrite.status, 404);
  assert.equal(db.orders.length, 1);
});
