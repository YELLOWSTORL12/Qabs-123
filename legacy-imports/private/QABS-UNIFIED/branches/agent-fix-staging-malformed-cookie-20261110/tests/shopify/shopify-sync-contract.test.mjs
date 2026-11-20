import test from 'node:test';
import assert from 'node:assert/strict';
import {
  InMemoryShopifySyncStore,
  acceptShopifySyncEvent,
  createShopifySyncEvent,
  signShopifyWebhookForTest,
  verifyShopifyWebhookHmac,
} from '../../packages/shopify-sync-contract/index.mjs';

const eventInput = {
  eventId: 'evt_shopify_1', tenantId: 'tenant-synthetic', shopDomain: 'synthetic-shop.myshopify.com',
  topic: 'products/update', resourceId: 'product_1', action: 'upsert',
  occurredAt: '2026-11-09T00:00:00.000Z', idempotencyKey: 'shopify_idem_1', payloadDigest: 'sha256_digest_1',
};

test('Shopify webhook HMAC verifies locally and rejects invalid signatures', () => {
  const body = JSON.stringify({ id: 1, title: 'synthetic' });
  const signature = signShopifyWebhookForTest(body);
  assert.deepEqual(verifyShopifyWebhookHmac(body, signature, 'local-test-only'), { verified: true });
  assert.throws(() => verifyShopifyWebhookHmac(body, 'invalid', 'local-test-only'), /WEBHOOK_SIGNATURE_INVALID/);
});

test('sync event is tenant/shop scoped and excludes credentials or payload data', () => {
  const event = createShopifySyncEvent(eventInput);
  assert.equal(event.tenantId, 'tenant-synthetic');
  assert.equal('accessToken' in event, false);
  assert.equal('payload' in event, false);
  assert.throws(() => createShopifySyncEvent({ ...eventInput, apiKey: 'must-reject' }), /INVALID_SYNC_EVENT/);
  assert.throws(() => createShopifySyncEvent({ ...eventInput, shopDomain: 'not-shopify.example' }), /INVALID_SHOP_DOMAIN/);
});

test('sync replay is idempotent, conflicts are rejected, and tenants do not collide', async () => {
  const store = new InMemoryShopifySyncStore();
  const event = createShopifySyncEvent(eventInput);
  assert.equal((await acceptShopifySyncEvent(store, event)).replay, false);
  assert.equal((await acceptShopifySyncEvent(store, event)).replay, true);
  await assert.rejects(() => acceptShopifySyncEvent(store, { ...event, action: 'delete' }), (error) => error.code === 'SYNC_EVENT_CONFLICT');
  assert.equal((await acceptShopifySyncEvent(store, { ...event, tenantId: 'tenant-other' })).replay, false);
  await assert.rejects(() => acceptShopifySyncEvent(store, { ...event, accessToken: 'must-reject' }), (error) => error.code === 'INVALID_SYNC_EVENT');
});

test('sync contract rejects accessors and unsupported actions', () => {
  const input = { ...eventInput };
  Object.defineProperty(input, 'tenantId', { enumerable: true, get() { throw new Error('must not read'); } });
  assert.throws(() => createShopifySyncEvent(input), /ACCESSOR_INPUT/);
  assert.throws(() => createShopifySyncEvent({ ...eventInput, action: 'charge' }), /INVALID_ACTION/);
});
