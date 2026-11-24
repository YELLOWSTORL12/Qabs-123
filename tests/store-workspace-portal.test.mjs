import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const root = new URL('../infrastructure/cloudflare/workers/qabs-isolated-staging-worker-staging/', import.meta.url);
const [page, entry, commerce] = await Promise.all([
  readFile(new URL('store-workspace.mjs', root), 'utf8'),
  readFile(new URL('entrypoint.mjs', root), 'utf8'),
  readFile(new URL('commerce.mjs', root), 'utf8')
]);

test('authenticated store workspace page is routed inside the isolated staging worker', () => {
  assert.ok(entry.includes("import { storeWorkspacePage } from './store-workspace.mjs'"));
  assert.ok(entry.includes("url.pathname === '/workspace/stores'"));
  assert.ok(entry.includes('currentUser(env.DB, request)'));
  assert.ok(entry.includes("pageShell('إدارة المتاجر — قبس', page.body, page.script)"));
  assert.ok(page.includes('id="dash-stores"'));
});

test('store creation and product/order views use existing tenant-scoped commerce endpoints', () => {
  assert.ok(page.includes('/api/platform/stores'));
  assert.ok(page.includes("encodeURIComponent(store.id)+'/products'"));
  assert.ok(page.includes("encodeURIComponent(store.id)+'/orders'"));
  assert.ok(commerce.includes('UNIQUE (tenant_id, slug)'));
  assert.ok(commerce.includes('WHERE id = ?1 AND tenant_id = ?2'));
  assert.ok(page.includes('store.createdAt'));
});

test('workspace does not enable publishing, domains or payment collection', () => {
  assert.ok(page.includes('لا يوجد نشر أو تحصيل مدفوعات أو ربط نطاقات'));
  assert.ok(page.includes('لا يتم شراء نطاق أو تفعيل الدفع أو نشر المتجر'));
  assert.ok(page.includes('الدفع: غير مفعّل'));
  assert.doesNotMatch(page, /stripe|payment_intent|checkout|activatePayment/i);
});

test('commerce API remains authenticated, same-origin and tenant scoped', () => {
  assert.ok(commerce.includes('if (!sameOrigin(request))'));
  assert.ok(commerce.includes("if (!user) return json({ error: 'AUTH_REQUIRED' }, 401)"));
  assert.ok(commerce.includes('const tenantId = membership.tenant_id'));
  assert.ok(commerce.includes('WHERE tenant_id = ?1 ORDER BY created_at DESC'));
  assert.ok(commerce.includes('WHERE store_id = ?1 AND tenant_id = ?2'));
  assert.ok(commerce.includes('paymentEnabled: false'));
});
