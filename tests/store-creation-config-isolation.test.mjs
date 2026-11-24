import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const source = await readFile(new URL('../infrastructure/cloudflare/workers/qabs-isolated-staging-worker-staging/commerce.mjs', import.meta.url), 'utf8');

test('store creation persists optional platform configuration in a tenant-scoped table', () => {
  assert.match(source, /CREATE TABLE IF NOT EXISTS staging_store_configs/);
  assert.match(source, /tenant_id TEXT NOT NULL REFERENCES staging_tenants/);
  assert.match(source, /platform TEXT NOT NULL DEFAULT 'qabs_native'/);
  assert.match(source, /template_id TEXT/);
  assert.match(source, /currency TEXT NOT NULL DEFAULT 'SAR'/);
  assert.match(source, /description TEXT NOT NULL DEFAULT ''/);
});

test('store creation accepts only supported platforms and validates currency and description', () => {
  assert.match(source, /\['qabs_native', 'shopify', 'custom'\]\.includes\(platform\)/);
  assert.match(source, /!\/\^\[A-Z\]\{3\}\$\//);
  assert.match(source, /input\?\.description\.length <= 2000/);
});

test('store ownership comes from the authenticated tenant, never a client owner_id', () => {
  assert.match(source, /const user = await currentUser\(env\.DB, request\)/);
  assert.match(source, /const membership = await tenantFor\(env\.DB, user\)/);
  assert.match(source, /tenantId = membership\.tenant_id/);
  assert.match(source, /INSERT INTO staging_store_configs \(store_id, tenant_id/);
  assert.doesNotMatch(source, /input\?\.owner_id|body\?\.owner_id/);
});

test('new stores remain drafts and payments are not activated', () => {
  assert.match(source, /'draft', \?5/);
  assert.match(source, /paymentEnabled: false/);
});
