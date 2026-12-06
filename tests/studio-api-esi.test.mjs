import test from 'node:test';
import assert from 'node:assert/strict';
import { createStudioApi } from '../src/services/studioApi.mjs';

const json = (status, payload) => ({
  ok: status >= 200 && status < 300,
  status,
  headers: { get: () => 'application/json' },
  json: async () => payload
});

test('loads the tenant workspace through one unified read facade', async () => {
  const calls = [];
  const payloadByPath = {
    '/studio/api/stores/store-123/products': { products: [{ id: 'p-1' }] },
    '/studio/api/stores/store-123/orders': { orders: [{ id: 'o-1' }] },
    '/studio/api/stores/store-123/customers': { customers: [{ id: 'c-1' }] },
    '/studio/api/stores/store-123/discounts': { discounts: [{ id: 'd-1' }] },
    '/studio/api/stores/store-123/shipping-zones': { shipping_zones: [{ id: 'z-1' }] },
    '/studio/api/stores/store-123/inventory': { movements: [{ id: 'i-1' }] },
    '/studio/api/stores/store-123/domains': { domains: [{ id: 'domain-1' }] }
  };
  const api = createStudioApi({ fetchImpl: async (url, options) => {
    calls.push({ url, options });
    return json(200, payloadByPath[url]);
  }});
  const snapshot = await api.loadStoreWorkspace('store-123');
  assert.deepEqual(snapshot, {
    storeId: 'store-123',
    products: [{ id: 'p-1' }],
    orders: [{ id: 'o-1' }],
    customers: [{ id: 'c-1' }],
    discounts: [{ id: 'd-1' }],
    shippingZones: [{ id: 'z-1' }],
    inventory: [{ id: 'i-1' }],
    domains: [{ id: 'domain-1' }]
  });
  assert.equal(calls.length, 7);
  assert.ok(calls.every(call => call.options.method === 'GET' && call.options.credentials === 'same-origin'));
});

test('requires a store identity before loading a unified workspace', async () => {
  const api = createStudioApi({ fetchImpl: async () => json(200, {}) });
  await assert.rejects(api.loadStoreWorkspace(''), /store_id_required/);
});
