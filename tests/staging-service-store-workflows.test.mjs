import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const platform = await readFile(new URL('../infrastructure/cloudflare/workers/qabs-isolated-staging-worker-staging/platform.mjs', import.meta.url), 'utf8');
const commerce = await readFile(new URL('../infrastructure/cloudflare/workers/qabs-isolated-staging-worker-staging/commerce.mjs', import.meta.url), 'utf8');

test('platform service requests expose a platform-admin list and status transition', () => {
  assert.match(platform, /\/admin\/requests/);
  assert.match(platform, /platformAdmin/);
  assert.match(platform, /request\.status\.updated/);
  assert.match(platform, /WHERE r\.id = \?1/);
  assert.match(platform, /FROM staging_requests r JOIN staging_users u/);
});

test('store review is restricted to explicit platform admin grants and audited', () => {
  assert.match(commerce, /\/admin\/stores/);
  assert.match(commerce, /\['admin', 'super_admin'\]/);
  assert.match(commerce, /store\.reviewed/);
  assert.match(commerce, /WHERE s\.id = \?1/);
});

test('product updates and order status changes remain tenant-scoped and auditable', () => {
  assert.match(commerce, /products\\/\(\[\^\/\]\+\)/);
  assert.match(commerce, /product\.updated/);
  assert.match(commerce, /orders\\/\(\[\^\/\]\+\)\\/status/);
  assert.match(commerce, /order\.status\.updated/);
  assert.match(commerce, /paymentEnabled: false/);
});

test('admin routes fail closed and order operations do not activate payment', () => {
  assert.match(platform, /if \(!platformAdmin\) return json\(\{ error: 'FORBIDDEN' \}, 403\)/);
  assert.match(commerce, /if \(!platformAdmin\) return json\(\{ error: 'FORBIDDEN' \}, 403\)/);
  assert.match(commerce, /paymentEnabled: false/);
});
