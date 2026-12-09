import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const source = await readFile(new URL('../infrastructure/cloudflare/workers/qabs-isolated-staging-worker-staging/commerce.mjs', import.meta.url), 'utf8');

test('store creation is tenant scoped and never trusts a client owner_id', () => {
  assert.match(source, /currentUser\(env\.DB, request\)/);
  assert.match(source, /tenantFor\(env\.DB, user\)/);
  assert.match(source, /INSERT INTO staging_stores \(id, tenant_id, name, slug, status, created_at\)/);
  assert.doesNotMatch(source, /input\?\.owner_id|body\.owner_id/);
});

test('store creation preserves draft status and validates optional configuration', () => {
  assert.match(source, /'draft'/);
  assert.match(source, /qabs_native/);
  assert.match(source, /shopify/);
  assert.match(source, /custom/);
  assert.match(source, /staging_store_settings/);
  assert.match(source, /currency/);
  assert.match(source, /template_id/);
  assert.match(source, /description/);
});

test('store settings are tenant-owned through the parent store foreign key', () => {
  assert.match(source, /store_id TEXT PRIMARY KEY REFERENCES staging_stores\(id\) ON DELETE CASCADE/);
  assert.match(source, /UNIQUE \(tenant_id, slug\)/);
});
