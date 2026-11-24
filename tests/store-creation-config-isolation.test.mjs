import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const source = await readFile(new URL('../infrastructure/cloudflare/workers/qabs-isolated-staging-worker-staging/commerce.mjs', import.meta.url), 'utf8');

test('store configuration uses a separate tenant-scoped table with cascading ownership', () => {
  assert.match(source, /CREATE TABLE IF NOT EXISTS staging_store_configs/);
  assert.match(source, /store_id TEXT PRIMARY KEY REFERENCES staging_stores\(id\) ON DELETE CASCADE/);
  assert.match(source, /tenant_id TEXT NOT NULL REFERENCES staging_tenants\(id\) ON DELETE CASCADE/);
  for (const column of ['platform TEXT', 'template_id TEXT', 'currency TEXT', 'description TEXT', 'created_at TEXT NOT NULL', 'updated_at TEXT NOT NULL']) {
    assert.ok(source.includes(column), `missing config column: ${column}`);
  }
  assert.equal((source.match(/CREATE TABLE IF NOT EXISTS staging_store_configs/g) || []).length, 1);
});

test('store configuration GET is tenant-scoped and hides missing or foreign stores with NOT_FOUND', () => {
  assert.match(source, /if \(storeConfigMatch && request\.method === 'GET'\)/);
  assert.match(source, /const store = await storeFor\(env\.DB, tenantId, storeId\)/);
  assert.match(source, /if \(!store\) return json\(\{ error: 'NOT_FOUND' \}, 404\)/);
  assert.match(source, /SELECT platform, template_id, currency, description, created_at, updated_at FROM staging_store_configs WHERE store_id = \?1 AND tenant_id = \?2/);
  assert.match(source, /if \(!config\) return json\(\{ error: 'NOT_FOUND' \}, 404\)/);
});

test('store configuration PATCH validates only supported fields and scopes every read/write to the authenticated tenant', () => {
  assert.ok(source.includes("'/stores/([^/]+)/config'"));
  assert.match(source, /if \(storeConfigMatch && request\.method === 'PATCH'\)/);
  assert.match(source, /const allowed = \['platform', 'template_id', 'currency', 'description'\]/);
  assert.match(source, /WHERE store_id = \?1 AND tenant_id = \?2/);
  assert.match(source, /ON CONFLICT\(store_id\) DO UPDATE[\s\S]*?WHERE staging_store_configs\.tenant_id = excluded\.tenant_id/);
  assert.match(source, /if \(!store\) return json\(\{ error: 'NOT_FOUND' \}, 404\)/);
  assert.match(source, /!\/\^\[A-Z\]\{3\}\$\/\.test\(currency\)/);
});

test('store ownership comes from the authenticated tenant, never a client-supplied tenant or owner', () => {
  assert.match(source, /const user = await currentUser\(env\.DB, request\)/);
  assert.match(source, /const membership = await tenantFor\(env\.DB, user\)/);
  assert.match(source, /const tenantId = membership\.tenant_id/);
  assert.match(source, /INSERT INTO staging_stores \(id, tenant_id, name, slug, status, created_at\)/);
  assert.match(source, /INSERT INTO staging_store_configs \(store_id, tenant_id/);
  assert.doesNotMatch(source, /input\?\.tenant_id|input\?\.owner_id|body\?\.tenant_id|body\?\.owner_id/);
});

test('new stores remain drafts and payment activation is not part of store creation', () => {
  assert.match(source, /status TEXT NOT NULL DEFAULT 'draft'/);
  assert.match(source, /paymentEnabled: false/);
  assert.doesNotMatch(source, /UPDATE staging_stores SET status = ['"]active/);
});
