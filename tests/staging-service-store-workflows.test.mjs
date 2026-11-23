import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const platform = await readFile(new URL('../infrastructure/cloudflare/workers/qabs-isolated-staging-worker-staging/platform.mjs', import.meta.url), 'utf8');
const commerce = await readFile(new URL('../infrastructure/cloudflare/workers/qabs-isolated-staging-worker-staging/commerce.mjs', import.meta.url), 'utf8');

test('platform service requests expose a platform-admin list and audited status transition', () => {
  for (const fragment of ['/admin/requests', 'platformAdmin', 'request.status.updated', 'FROM staging_requests r JOIN staging_users u']) assert.ok(platform.includes(fragment), fragment);
});

test('store review is restricted to explicit platform admin grants and audited', () => {
  for (const fragment of ['/admin/stores', "['admin', 'super_admin']", 'store.reviewed']) assert.ok(commerce.includes(fragment), fragment);
});

test('product updates and order status changes remain tenant-scoped and auditable', () => {
  for (const fragment of ['product.updated', 'order.status.updated', 'paymentEnabled: false', 'WHERE id = ?1 AND tenant_id = ?2']) assert.ok(commerce.includes(fragment), fragment);
});

test('admin routes fail closed', () => {
  assert.ok(platform.includes("if (!platformAdmin) return json({ error: 'FORBIDDEN' }, 403)"));
  assert.ok(commerce.includes("if (!platformAdmin) return json({ error: 'FORBIDDEN' }, 403)"));
});
