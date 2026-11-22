import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeStoreSetup } from '../infrastructure/cloudflare/workers/qabs-digital-portal-staging/workspace-stores.mjs';

test('store setup normalizes a supported draft configuration', () => {
  assert.deepEqual(normalizeStoreSetup({
    kind: 'physical',
    language: 'ar',
    country: 'US',
    currency: 'USD',
    time_zone: 'UTC'
  }), {
    kind: 'physical',
    language: 'ar',
    country: 'US',
    currency: 'USD',
    time_zone: 'UTC'
  });
});

test('store setup rejects unknown fields and unsupported configuration values', () => {
  assert.throws(() => normalizeStoreSetup({
    kind: 'physical', language: 'ar', country: 'US',
    currency: 'USD', time_zone: 'UTC', published: true
  }), /invalid_fields/);
  assert.throws(() => normalizeStoreSetup({
    kind: 'physical', language: 'fr', country: 'US',
    currency: 'USD', time_zone: 'UTC'
  }), /invalid_store_setup/);
  assert.throws(() => normalizeStoreSetup({
    kind: 'physical', language: 'ar', country: 'US',
    currency: 'NOTREAL', time_zone: 'UTC'
  }), /invalid_currency/);
  assert.throws(() => normalizeStoreSetup({
    kind: 'physical', language: 'ar', country: 'US',
    currency: 'USD', time_zone: 'Not/AZone'
  }), /invalid_time_zone/);
});
