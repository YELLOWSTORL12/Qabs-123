import { issueCsrf } from './qabs-csrf-fixture.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import worker from '../infrastructure/cloudflare/workers/qabs-isolated-staging-worker-staging/entrypoint.mjs';
import { sha256 } from '../infrastructure/cloudflare/workers/qabs-isolated-staging-worker-staging/auth.mjs';
import {
  EXPECTED_D1_NAME, EXPECTED_D1_UUID, EXPECTED_R2_BUCKET
} from '../infrastructure/cloudflare/workers/qabs-isolated-staging-worker-staging/manifest-guard.mjs';


class PlatformCommerceD1Mock {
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
    this.stores = [];
    this.storeAccess = [];
    this.products = [];
    this.orders = [];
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
    if (sql.includes('FROM staging_stores WHERE id = ?1 AND tenant_id = ?2')) {
      return this.stores.find(row => row.id === params[0] && row.tenant_id === params[1] && this.storeAccess.some(a => a.store_id === row.id && a.tenant_id === row.tenant_id && a.user_id === params[2])) || null;
    }
    if (sql.includes('FROM staging_products WHERE id = ?1')) {
      return this.products.find(row => row.id === params[0]) || null;
    }
    if (sql.includes('FROM staging_orders WHERE id = ?1')) {
      return this.orders.find(row => row.id === params[0]) || null;
    }
    return null;
  }
  async all(sql, params) {
    if (sql.includes('FROM staging_user_role_grants')) return { results: [{ role: 'customer' }] };
    if (sql.includes('FROM staging_stores WHERE tenant_id = ?1')) {
      return { results: this.stores.filter(row => row.tenant_id === params[0] && this.storeAccess.some(a => a.store_id === row.id && a.tenant_id === row.tenant_id && a.user_id === params[1])) };
    }
    if (sql.includes('FROM staging_products WHERE store_id = ?1 AND tenant_id = ?2')) {
      return { results: this.products.filter(row => row.store_id === params[0] && row.tenant_id === params[1]) };
    }
    if (sql.includes('FROM staging_orders WHERE store_id = ?1 AND tenant_id = ?2')) {
      return { results: this.orders.filter(row => row.store_id === params[0] && row.tenant_id === params[1]) };
    }
    return { results: [] };
  }
  async run(sql, params) {
    if (sql.includes('INSERT INTO staging_stores')) {
      const [id, tenant_id, name, slug, created_at] = params;
      this.stores.push({ id, tenant_id, name, slug, status: 'draft', created_at });
    } else if (sql.includes('INSERT INTO staging_store_access')) {
      const [store_id, tenant_id, user_id] = params; this.storeAccess.push({store_id, tenant_id, user_id});
    } else if (sql.includes('INSERT INTO staging_products')) {
      const [id, tenant_id, store_id, name, sku, price_cents, stock, timestamp] = params;
      this.products.push({ id, tenant_id, store_id, name, sku, price_cents, stock, created_at: timestamp, updated_at: timestamp });
    } else if (sql.includes('INSERT INTO staging_orders')) {
      const [id, tenant_id, store_id, customer_email, total_cents, currency, payload_json, timestamp] = params;
      this.orders.push({ id, tenant_id, store_id, customer_email, status: 'pending', total_cents, currency, payload_json, created_at: timestamp, updated_at: timestamp });
    } else if (sql.includes('INSERT INTO staging_audit_events')) {
      this.auditEvents.push({ id: params[0], tenant_id: params[1], actor_id: params[2], action: params[3], resource_type: params[4], resource_id: params[5] });
    }
    return { meta: { changes: 1 } };
  }
  async batch(statements) {
    const results = [];
    for (const statement of statements) results.push(await statement.run());
    return results;
  }
}

async function setup() {
  const db = new PlatformCommerceD1Mock();
  for (const [userId, token] of [['user-a', 'synthetic-commerce-session-a'], ['user-b', 'synthetic-commerce-session-b']]) {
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
  const sessions = { a: await issueCsrf(worker, env, 'synthetic-commerce-session-a'), b: await issueCsrf(worker, env, 'synthetic-commerce-session-b') };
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

test('platform commerce creates tenant-scoped stores, products and unpaid internal orders', async () => {
  const { db, request } = await setup();
  const storeResponse = await request('a', '/api/platform/stores', 'POST', { name: 'Synthetic Store A', slug: 'synthetic-store-a' });
  assert.equal(storeResponse.status, 201);
  const store = (await storeResponse.json()).store;
  assert.equal(store.status, 'draft');
  assert.equal(store.tenantId, 'tenant-a');

  const productResponse = await request('a', '/api/platform/stores/' + store.id + '/products', 'POST', {
    name: 'Synthetic Product A', sku: 'SKU-SYN-A', price_cents: 12345, stock: 4
  });
  assert.equal(productResponse.status, 201);
  const product = (await productResponse.json()).product;
  assert.equal(product.priceCents, 12345);
  assert.equal(product.stock, 4);
  assert.equal(product.tenantId, 'tenant-a');

  const orderResponse = await request('a', '/api/platform/stores/' + store.id + '/orders', 'POST', {
    total_cents: 100, currency: 'USD', customer_email: 'customer-a@example.invalid', payload: { synthetic: true }
  });
  assert.equal(orderResponse.status, 201);
  const orderBody = await orderResponse.json();
  assert.equal(orderBody.order.totalCents, 100);
  assert.equal(orderBody.order.status, 'pending');
  assert.equal(orderBody.paymentEnabled, false);

  const products = await request('a', '/api/platform/stores/' + store.id + '/products');
  const orders = await request('a', '/api/platform/stores/' + store.id + '/orders');
  assert.equal(products.status, 200);
  assert.deepEqual((await products.json()).products.map(row => row.id), [product.id]);
  assert.equal(orders.status, 200);
  assert.deepEqual((await orders.json()).orders.map(row => row.id), [orderBody.order.id]);
  assert.deepEqual(db.auditEvents.map(row => row.action), ['store.created', 'product.created', 'order.created']);
});

test('platform commerce prevents cross-tenant store, product and order reads and writes', async () => {
  const { db, request } = await setup();
  const storeResponse = await request('a', '/api/platform/stores', 'POST', { name: 'Synthetic Store A', slug: 'synthetic-store-a' });
  const storeId = (await storeResponse.json()).store.id;
  const productCount = db.products.length;
  const orderCount = db.orders.length;

  const crossStore = await request('b', '/api/platform/stores/' + storeId);
  const crossProducts = await request('b', '/api/platform/stores/' + storeId + '/products');
  const crossOrders = await request('b', '/api/platform/stores/' + storeId + '/orders');
  const crossWrite = await request('b', '/api/platform/stores/' + storeId + '/products', 'POST', {
    name: 'Forbidden Product', sku: 'SKU-CROSS', price_cents: 1, stock: 1
  });
  assert.equal(crossStore.status, 404);
  assert.equal(crossProducts.status, 404);
  assert.equal(crossOrders.status, 404);
  assert.equal(crossWrite.status, 404);
  assert.equal(db.products.length, productCount);
  assert.equal(db.orders.length, orderCount);

  const storeB = await request('b', '/api/platform/stores', 'POST', { name: 'Synthetic Store B', slug: 'synthetic-store-b' });
  assert.equal(storeB.status, 201);
  assert.equal((await storeB.json()).store.tenantId, 'tenant-b');
});
