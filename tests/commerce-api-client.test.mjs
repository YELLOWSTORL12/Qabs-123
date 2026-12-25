import test from 'node:test';
import assert from 'node:assert/strict';
import { createStudioApi } from '../src/services/studioApi.mjs';

const json = (status, payload) => ({
  ok: status >= 200 && status < 300,
  status,
  headers: { get: () => 'application/json' },
  json: async () => payload,
});

test('commerce client exposes store-scoped customer, order and inventory routes', async () => {
  const calls = [];
  const api = createStudioApi({ fetchImpl: async (url, options) => {
    calls.push({ url, options });
    return url.endsWith('/me') ? json(200, { csrfToken: 'csrf-commerce' }) : json(200, { ok: true });
  }});
  await api.listCustomers('store-1');
  await api.createOrder('store-1', { total_minor: 1000, customer_email: 'buyer@example.test', customer_name: 'Buyer', items: [] });
  await api.adjustInventory('store-1', { product_id: 'product-1', quantity_delta: 3, reason: 'restock' });
  assert.deepEqual(calls.map(call => call.url), [
    '/studio/api/stores/store-1/customers',
    '/studio/api/me',
    '/studio/api/stores/store-1/orders',
    '/studio/api/stores/store-1/inventory',
  ]);
  assert.equal(calls[2].options.method, 'POST');
  assert.equal(calls[3].options.method, 'POST');
  assert.equal(new Headers(calls[2].options.headers).get('X-CSRF-Token'), 'csrf-commerce');
  assert.equal(new Headers(calls[3].options.headers).get('X-CSRF-Token'), 'csrf-commerce');
});

test('commerce client exposes discounts, shipping and domain routes', async () => {
  const calls = [];
  const api = createStudioApi({ fetchImpl: async (url, options) => {
    calls.push({ url, options });
    return url.endsWith('/me') ? json(200, { csrfToken: 'csrf-settings' }) : json(200, { ok: true });
  }});
  await api.listDiscounts('store-1');
  await api.createDiscount('store-1', { code: 'WELCOME', discount_type: 'percentage', value_minor_or_percent: 10 });
  await api.listShippingZones('store-1');
  await api.requestDomainVerification('store-1', 'shop.example.test');
  assert.deepEqual(calls.map(call => call.url), [
    '/studio/api/stores/store-1/discounts',
    '/studio/api/me',
    '/studio/api/stores/store-1/discounts',
    '/studio/api/stores/store-1/shipping-zones',
    '/studio/api/stores/store-1/domains',
  ]);
  assert.equal(calls[2].options.method, 'POST');
  assert.equal(calls[4].options.method, 'POST');
  assert.equal(new Headers(calls[2].options.headers).get('X-CSRF-Token'), 'csrf-settings');
  assert.equal(new Headers(calls[4].options.headers).get('X-CSRF-Token'), 'csrf-settings');
});
