import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const root = new URL('../infrastructure/cloudflare/workers/qabs-isolated-staging-worker-staging/', import.meta.url);
const source = await readFile(new URL('entrypoint.mjs', root), 'utf8');

test('stores page keeps the approved QABS visual shell and RTL layout', () => {
  assert.match(source, /function storesPage\(user\)/);
  assert.match(source, /lang=\\"ar\\" dir=\\"rtl\\"/);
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

test('external Shopify connection remains explicitly staging-only and disabled', () => {
  assert.match(source, /ربط Shopify/);
  assert.match(source, /الاتصال الفعلي متوقف/);
  assert.match(source, /لن يتم تعديل أي متجر حقيقي/);
});
