import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const root = new URL('../infrastructure/cloudflare/workers/qabs-isolated-staging-worker-staging/', import.meta.url);
const source = await readFile(new URL('native-store-commerce.mjs', root), 'utf8');
const entry = await readFile(new URL('entrypoint.mjs', root), 'utf8');

test('native commerce schema is tenant and store scoped', () => {
  for (const table of ['native_store_products','native_store_variants','native_store_media','native_inventory_locations','native_inventory_levels','native_inventory_movements','native_store_customers','native_store_orders','native_store_order_items','native_fulfillments','native_store_audit_events']) {
    assert.match(source, new RegExp('CREATE TABLE IF NOT EXISTS ' + table));
  }
  assert.match(source, /tenant_id TEXT NOT NULL REFERENCES staging_tenants/);
  assert.match(source, /store_id TEXT NOT NULL REFERENCES staging_stores/);
});

test('API reuses the authenticated Studio staging session and tenant membership', () => {
  assert.match(source, /currentUser\(env\.DB,request\)/);
  assert.match(source, /tenantFor\(env\.DB,user\)/);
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
  assert.match(source, /payment_status TEXT NOT NULL DEFAULT 'unpaid' CHECK\(payment_status IN \('unpaid','not_applicable'\)\)/);
  assert.match(source, /paymentsEnabled:false/);
  assert.doesNotMatch(source, /stripe|payment_intent|card_number|mark_paid/i);
});

test('native API is wired into the isolated worker only', () => {
  assert.match(entry, /nativeStoreCommerceRoute/);
  assert.match(entry, /assertIsolatedRuntime\(env\)/);
});

test('inventory ledger records each adjustment with tenant/store scope and idempotency', () => {
  assert.match(source, /CREATE TABLE IF NOT EXISTS native_inventory_movements/);
  assert.match(source, /UNIQUE\(tenant_id,idempotency_key\)/);
  assert.match(source, /quantity_before INTEGER NOT NULL/);
  assert.match(source, /quantity_after INTEGER NOT NULL/);
  assert.match(source, /resource==='inventory'&&parts\[5\]==='movements'/);
  assert.match(source, /changes\(\)=1 AND EXISTS/);
  assert.match(source, /IDEMPOTENCY_CONFLICT/);
  assert.match(source, /replay\.reason===reason/);
});

test('inventory initialization and adjustments prevent negative stock and require reasons', () => {
  assert.match(source, /resource==='inventory'&&parts\[5\]==='levels'/);
  assert.match(source, /INVENTORY_LEVEL_NOT_INITIALIZED/);
  assert.match(source, /INSUFFICIENT_STOCK/);
  assert.match(source, /INVALID_INVENTORY_ADJUSTMENT/);
  assert.match(source, /!reason\|\|!key/);
});

test('inventory and location reads are scoped to authenticated tenant and store', () => {
  assert.match(source, /FROM native_inventory_levels l[\s\S]*?WHERE l\.tenant_id=\?1 AND l\.store_id=\?2/);
  assert.match(source, /FROM native_inventory_movements WHERE tenant_id=\?1 AND store_id=\?2/);
  assert.match(source, /FROM native_inventory_locations WHERE tenant_id=\?1 AND store_id=\?2/);
});

test('inventory subroutes are separated from the inventory collection route', () => {
  assert.match(source, /resource==='inventory'&&parts\.length===5&&request\.method==='GET'/);
  assert.match(source, /resource==='inventory'&&parts\.length===5&&request\.method==='POST'/);
  assert.match(source, /parts\[5\]==='levels'/);
  assert.match(source, /parts\[5\]==='movements'/);
});
