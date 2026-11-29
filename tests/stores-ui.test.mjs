import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const root = new URL('../infrastructure/cloudflare/workers/qabs-isolated-staging-worker-staging/', import.meta.url);
const source = await readFile(new URL('entrypoint.mjs', root), 'utf8');
const sectionSource = await readFile(new URL('workspace-section.mjs', root), 'utf8');
const platform = await readFile(new URL('platform.mjs', root), 'utf8');
const commerce = await readFile(new URL('commerce.mjs', root), 'utf8');

test('stores page keeps the approved QABS visual shell and RTL layout', () => {
  assert.match(source, /function storesPage\(user\)/);
  assert.match(source, /lang="ar" dir="rtl"/);
  assert.match(source, /--navy:#003f3d/);
  assert.match(source, /متاجري/);
  assert.match(source, /qabs-sidebar/);
  assert.match(source, /qabs-staging-alert/);
});

test('stores page is protected by the existing auth session', () => {
  assert.match(source, /url\.pathname === '\/stores-v2\/my-stores'/);
  assert.match(source, /const user = await authMe\(request\); return user \? html\(storesPage\(user\)\) : redirect\('\/login\?portal=workspace'\)/);
});

test('stores UI is wired to tenant-scoped platform APIs', () => {
  for (const path of ['/api/platform/stores', '/products', '/orders']) assert.match(source, new RegExp(path.replaceAll('/', '\\/')));
  assert.match(source, /storeForm\.addEventListener/);
  assert.match(source, /productForm\.addEventListener/);
});

test('inventory and order controls are connected to guarded staging APIs', () => {
  assert.match(source, /inventoryForm\.addEventListener/);
  assert.match(source, /orderForm\.addEventListener/);
  assert.match(source, /inventory-adjust/);
  assert.match(source, /order-status-select/);
  assert.match(source, /method:'PATCH'/);
  assert.match(commerce, /productMatch/);
  assert.match(commerce, /orderMatch/);
  assert.match(commerce, /product\.stock\.updated/);
  assert.match(commerce, /order\.status\.updated/);
});

test('all dashboard sections have protected routes and usable staging surfaces', () => {
  for (const path of ['/workspace/orders', '/workspace/documents', '/workspace/billing', '/workspace/credits', '/workspace/crypto', '/workspace/support', '/workspace/settings', '/workspace/service-requests', '/service-requests']) {
    assert.match(source, new RegExp(path.replaceAll('/', '\\/')));
  }
  assert.match(source, /workspaceSectionPage/);
  assert.match(sectionSource, /api\/platform\/documents/);
  assert.match(sectionSource, /api\/platform\/billing\/summary/);
  assert.match(sectionSource, /api\/platform\/requests/);
  assert.match(sectionSource, /غير مفعّل — Staging/);
  assert.ok(sectionSource.includes("+ '</style>'"));
  assert.match(commerce, /base \+ '\/documents'/);
  assert.match(commerce, /base \+ '\/billing\/summary'/);
  assert.match(commerce, /base \+ '\/billing\/credits\/consume'/);
});

test('external Shopify connection remains explicitly staging-only and disabled', () => {
  assert.match(source, /ربط Shopify/);
  assert.match(source, /الاتصال الفعلي متوقف/);
  assert.match(source, /لن يتم تعديل أي متجر حقيقي/);
});
