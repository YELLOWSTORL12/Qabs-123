import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const commerce = await readFile(new URL('../infrastructure/cloudflare/workers/qabs-isolated-staging-worker-staging/commerce.mjs', import.meta.url), 'utf8');
const native = await readFile(new URL('../infrastructure/cloudflare/workers/qabs-isolated-staging-worker-staging/native-store-commerce.mjs', import.meta.url), 'utf8');
const workspace = await readFile(new URL('../infrastructure/cloudflare/workers/qabs-isolated-staging-worker-staging/workspace-ui.mjs', import.meta.url), 'utf8');

test('cross-tenant store review requires explicit platform grants and audits each status update', () => {
  assert.match(commerce, /platformRoles\.includes\('admin'\).*platformRoles\.includes\('super_admin'\)/s);
  assert.match(commerce, /if \(!canReviewStores\) return json\(\{ error: 'FORBIDDEN' \}, 403\)/);
  assert.match(commerce, /UPDATE staging_stores SET status = \?1 WHERE id = \?2 AND tenant_id = \?3/);
  assert.match(commerce, /store\.review\.status\.updated/);
});

test('native product and order operations are scoped by tenant and store', () => {
  assert.match(native, /WHERE tenant_id=\?1 AND store_id=\?2/);
  assert.match(native, /UPDATE native_store_orders SET status=\?1,revision=revision\+1,updated_at=\?2 WHERE id=\?3 AND tenant_id=\?4 AND store_id=\?5 AND revision=\?6/);
  assert.match(native, /order\.status\.updated/);
});

test('workspace exposes customer request submission and role-gated administration', () => {
  assert.match(workspace, /\/api\/platform\/requests/);
  assert.match(workspace, /\/api\/platform\/admin\/requests/);
  assert.match(workspace, /user\.roles\.includes\('admin'\).*user\.roles\.includes\('super_admin'\)/s);
});
