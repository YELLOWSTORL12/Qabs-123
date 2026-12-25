import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

test('commerce sections use the store API instead of local-only state', async () => {
  const view = await readFile(new URL('../src/components/ServerCommerceView.tsx', import.meta.url), 'utf8');
  const app = await readFile(new URL('../src/App.tsx', import.meta.url), 'utf8');
  for (const method of ['listOrders', 'updateOrder', 'listProducts', 'adjustInventory', 'listDiscounts', 'createDiscount', 'listShippingZones', 'createShippingZone', 'listDomains', 'requestDomainVerification']) {
    assert.match(view, new RegExp(`api\\.${method}`));
  }
  assert.match(app, /SERVER_COMMERCE_SECTIONS/);
  assert.match(app, /ServerCommerceView/);
});
