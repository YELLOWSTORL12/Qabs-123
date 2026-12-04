#!/usr/bin/env node
// Synthetic-only live acceptance for isolated Preview product CRUD and tenant isolation.
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';

const base = process.argv[2];
if (!base) throw new Error('Preview origin argument is required');
const origin = new URL(base);
if (origin.protocol !== 'https:' || origin.pathname !== '/' || origin.search || origin.hash) throw new Error('Expected approved HTTPS Preview origin only');
const suffix = randomUUID();
const originHeader = origin.origin;
const api = path => new URL('/studio/api' + path, origin);
const credentials = label => ({
  email: `qabs-product-${label}-${suffix}@example.invalid`,
  password: `Qabs-product-${randomUUID()}-Aa9!`,
  displayName: `Synthetic Product ${label}`
});
async function request(path, { method = 'GET', body, cookie, csrf, revision } = {}) {
  const headers = { Accept: 'application/json', Origin: originHeader };
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  if (cookie) headers.Cookie = cookie;
  if (csrf) headers['X-CSRF-Token'] = csrf;
  if (revision !== undefined) headers['If-Match'] = String(revision);
  const response = await fetch(api(path), { method, headers, body: body === undefined ? undefined : JSON.stringify(body), redirect: 'manual', signal: AbortSignal.timeout(15000) });
  let payload = null; try { payload = await response.json(); } catch {}
  return { response, payload };
}
function cookieFrom(response) {
  const all = typeof response.headers.getSetCookie === 'function' ? response.headers.getSetCookie() : [response.headers.get('set-cookie') || ''];
  const value = all.find(item => item.startsWith('qabs_preview_session='));
  assert.ok(value, 'expected secure preview session cookie');
  return value.split(';', 1)[0];
}
async function register(user) {
  const r = await request('/auth/register', { method: 'POST', body: { ...user, businessType: 'individual', role: 'admin' } });
  assert.equal(r.response.status, 201, `synthetic registration failed: HTTP ${r.response.status}`);
  const cookie = cookieFrom(r.response);
  const me = await request('/me', { cookie });
  assert.equal(me.response.status, 200);
  assert.equal(me.payload.role, 'customer');
  return { cookie, csrf: me.payload.csrfToken };
}
const a = await register(credentials('A'));
const store = await request('/store-drafts', { method: 'POST', cookie: a.cookie, csrf: a.csrf, body: { name: `Synthetic Product Store ${suffix.slice(0,8)}` } });
assert.equal(store.response.status, 201);
const storeId = store.payload.store.id;
const sku = `QA-${suffix.slice(0,12)}`;
const created = await request(`/stores/${storeId}/products`, {
  method: 'POST', cookie: a.cookie, csrf: a.csrf,
  body: { title: 'Synthetic Product', description: 'Preview acceptance only', sku, barcode: '628000000001', category: 'QA', product_type: 'physical', cost_cents: 500, warehouse: 'QA Warehouse', price_cents: 1250, stock: 7, status: 'draft' }
});
assert.equal(created.response.status, 201, `product creation failed: HTTP ${created.response.status} ${JSON.stringify(created.payload)}`);
const product = created.payload.product;
assert.equal(product.sku, sku);
assert.equal(product.price_cents, 1250);
assert.equal(product.stock, 7);
assert.equal(product.product_type, 'physical');
const listed = await request(`/stores/${storeId}/products`, { cookie: a.cookie });
assert.equal(listed.response.status, 200);
assert.ok(listed.payload.products.some(item => item.id === product.id));
const updated = await request(`/stores/${storeId}/products/${product.id}`, { method: 'PATCH', cookie: a.cookie, csrf: a.csrf, revision: 1, body: { stock: 9 } });
assert.equal(updated.response.status, 200);
assert.equal(updated.payload.product.revision, 2);
assert.equal(updated.payload.product.stock, 9);
const stale = await request(`/stores/${storeId}/products/${product.id}`, { method: 'PATCH', cookie: a.cookie, csrf: a.csrf, revision: 1, body: { stock: 10 } });
assert.equal(stale.response.status, 409, 'stale revisions must not overwrite newer product data');
const csrfRejected = await request(`/stores/${storeId}/products`, { method: 'POST', cookie: a.cookie, body: { title: 'No CSRF', price_cents: 100, stock: 1 } });
assert.equal(csrfRejected.response.status, 403);
const b = await register(credentials('B'));
const foreignRead = await request(`/stores/${storeId}/products`, { cookie: b.cookie });
assert.equal(foreignRead.response.status, 404, 'foreign tenant must not read another store catalog');
const foreignWrite = await request(`/stores/${storeId}/products/${product.id}`, { method: 'PATCH', cookie: b.cookie, csrf: b.csrf, revision: 2, body: { stock: 0 } });
assert.equal(foreignWrite.response.status, 404, 'foreign tenant must not mutate another store product');

const customerCreated = await request(`/stores/${storeId}/customers`, {
  method: 'POST', cookie: a.cookie, csrf: a.csrf,
  body: { name: 'Synthetic Customer', email: `customer-${suffix}@example.invalid`, phone: '+1 555 0100', country: 'US', city: 'Austin' }
});
assert.equal(customerCreated.response.status, 201, `customer creation failed: HTTP ${customerCreated.response.status} ${JSON.stringify(customerCreated.payload)}`);
const customer = customerCreated.payload.customer;
assert.equal(customer.revision, 1);
const customerList = await request(`/stores/${storeId}/customers`, { cookie: a.cookie });
assert.ok(customerList.payload.customers.some(item => item.id === customer.id));
const customerUpdate = await request(`/stores/${storeId}/customers/${customer.id}`, { method: 'PATCH', cookie: a.cookie, csrf: a.csrf, revision: 1, body: { city: 'San Francisco' } });
assert.equal(customerUpdate.response.status, 200);
assert.equal(customerUpdate.payload.customer.revision, 2);
assert.equal(customerUpdate.payload.customer.city, 'San Francisco');
const customerStale = await request(`/stores/${storeId}/customers/${customer.id}`, { method: 'PATCH', cookie: a.cookie, csrf: a.csrf, revision: 1, body: { city: 'Denver' } });
assert.equal(customerStale.response.status, 409);
const foreignCustomers = await request(`/stores/${storeId}/customers`, { cookie: b.cookie });
assert.equal(foreignCustomers.response.status, 404, 'foreign tenant must not read another store customer list');
console.log('PASS synthetic product and customer create/list/update, CSRF enforcement, optimistic revision conflicts, and cross-tenant read/write denial.');
console.log(`Synthetic Preview records: 2 users, 1 store, 1 product. Store ID: ${storeId}; Product ID: ${product.id}. No real customer data, email delivery, or payment used.`);
