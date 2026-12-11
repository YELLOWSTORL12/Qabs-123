import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const root = new URL('../infrastructure/cloudflare/workers/qabs-isolated-staging-worker-staging/', import.meta.url);
const ui = await readFile(new URL('native-store-commerce-ui.mjs', root), 'utf8');
const entry = await readFile(new URL('entrypoint.mjs', root), 'utf8');

test('native store UI is available only through the authenticated workspace route', () => {
  assert.match(ui, /url\.pathname!=='\/workspace\/stores'/);
  assert.match(ui, /currentUser\(env\.DB,request\)/);
  assert.match(ui, /location:'\/login\?portal=workspace'/);
  assert.match(entry, /nativeStoreCommerceUiRoute/);
  assert.match(entry, /href="\/workspace\/stores"/);
});

test('native store UI uses tenant-scoped commerce APIs and supports products, variants and inventory', () => {
  for (const route of ['/products','/variants','/locations','/inventory/levels','/inventory','/inventory/movements']) {
    assert.ok(ui.includes(route), 'missing API route ' + route);
  }
  assert.match(ui, /idempotency-key/);
  assert.match(ui, /revision:level\.revision/);
  assert.match(ui, /loadStores\(\)/);
});

test('native store UI labels staging limitations and does not implement payments', () => {
  assert.match(ui, /بيئة Staging معزولة/);
  assert.match(ui, /لا توجد مدفوعات أو عمليات نشر حقيقية/);
  assert.doesNotMatch(ui, /stripe|payment_intent|card_number/i);
});
