import test from 'node:test';
import assert from 'node:assert/strict';
import { quoteQabsShipping } from '../legacy-imports/minshop/shipping/qabs-adapter.mjs';

const row = (overrides = {}) => ({ id: 'zone-1', store_id: 'store-1', countries_json: '["SA"]', carrier: 'Carrier A', rate_minor: 1250, free_above_minor: 5000, status: 'active', ...overrides });
const input = (overrides = {}) => ({ storeId: 'store-1', currency: 'sar', country: 'sa', subtotalMinor: 4999, zones: [row()], ...overrides });

test('overlapping carriers and thresholds stay independent in minor units', () => {
  const zones = [row(), row({ id: 'zone-2', carrier: 'Carrier B', countries_json: '["*"]', rate_minor: 900, free_above_minor: 4000 })];
  assert.deepEqual(quoteQabsShipping(input({ zones })), [
    { zoneId: 'zone-1', carrier: 'Carrier A', currency: 'SAR', amountMinor: 1250, free: false },
    { zoneId: 'zone-2', carrier: 'Carrier B', currency: 'SAR', amountMinor: 0, free: true },
  ]);
  const options = quoteQabsShipping(input({ zones, subtotalMinor: 5000, currency: 'JPY' }));
  assert.deepEqual(options.map(o => [o.amountMinor, o.free, o.currency]), [[0, true, 'JPY'], [0, true, 'JPY']]);
});

test('rejects a different store, including paused rows', () => {
  for (const status of ['active', 'paused']) assert.throws(() => quoteQabsShipping(input({ zones: [row({ store_id: 'other', status })] })), /store mismatch/);
});

test('paused zones and unsupported destinations do not offer shipping', () => {
  assert.deepEqual(quoteQabsShipping(input({ zones: [row({ status: 'paused' })] })), []);
  assert.deepEqual(quoteQabsShipping(input({ country: 'YE' })), []);
});

test('zero-rate options are valid and do not silently convert amounts', () => {
  assert.deepEqual(quoteQabsShipping(input({ zones: [row({ rate_minor: 0, free_above_minor: null })] }))[0], { zoneId: 'zone-1', carrier: 'Carrier A', currency: 'SAR', amountMinor: 0, free: false });
});

test('invalid input and malformed rows fail closed', () => {
  for (const changes of [
    { subtotalMinor: -1 }, { subtotalMinor: 1.5 }, { subtotalMinor: Number.MAX_SAFE_INTEGER + 1 },
    { currency: 'SARX' }, { country: '*' }, { zones: null },
    { zones: [row({ countries_json: 'not json' })] }, { zones: [row({ countries_json: '["SAUDI"]' })] },
    { zones: [row({ rate_minor: -1 })] }, { zones: [row({ rate_minor: '500' })] },
    { zones: [row({ free_above_minor: -1 })] }, { zones: [row({ status: 'enabled' })] },
    { zones: [row(), row()] }, { zones: [null] },
  ]) assert.throws(() => quoteQabsShipping(input(changes)));
});
