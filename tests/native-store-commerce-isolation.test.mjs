import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const root = new URL('../infrastructure/cloudflare/workers/qabs-isolated-staging-worker-staging/', import.meta.url);
const source = await readFile(new URL('native-store-commerce.mjs', root), 'utf8');
const schema = await readFile(new URL('store-schema.mjs', root), 'utf8');
const entry = await readFile(new URL('entrypoint.mjs', root), 'utf8');

test('native commerce schema is tenant and store scoped', () => {
  for (const table of ['native_store_products','native_store_variants','native_store_media','native_inventory_locations','native_inventory_levels','native_store_customers','native_store_orders','native_store_order_items','native_fulfillments','native_store_audit_events']) {
    assert.match(schema, new RegExp('CREATE TABLE IF NOT EXISTS ' + table));
  }
  assert.match(schema, /tenant_id TEXT NOT NULL REFERENCES staging_tenants/);
  assert.match(schema, /store_id TEXT NOT NULL REFERENCES staging_stores/);
});

test('API reuses the authenticated Studio staging session and tenant membership', () => {
  assert.match(source, /currentUser\(authDb,request\)/);
  assert.match(source, /tenantFor\(servicesDb,user\)/);
  assert.match(source, /WHERE id=\?1 AND tenant_id=\?2/);
  assert.match(source, /WRITE_ROLES/);
  assert.match(source, /ORIGIN_NOT_ALLOWED/);
});

test('product writes require idempotency and optimistic revisions', () => {
  assert.match(source, /IDEMPOTENCY_KEY_REQUIRED/);
  assert.match(source, /native_store_idempotency/);
  assert.match(source, /revision=\?8/);
  assert.match(source, /REVISION_CONFLICT/);
});

test('payments remain disabled and order payment state cannot be marked paid', () => {
  assert.match(schema, /payment_status TEXT NOT NULL DEFAULT 'unpaid' CHECK\(payment_status IN \('unpaid','not_applicable'\)\)/);
  assert.match(source, /paymentsEnabled:false/);
  assert.doesNotMatch(source, /stripe|payment_intent|card_number|mark_paid/i);
});

test('native API is wired into the isolated worker only', () => {
  assert.match(entry, /nativeStoreCommerceRoute/);
  assert.match(entry, /assertIsolatedRuntime\(env\)/);
});
