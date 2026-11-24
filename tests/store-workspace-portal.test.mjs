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
  assert.match(entry, /import \{ storeWorkspacePage \} from '\.\/store-workspace\.mjs'/);
  assert.match(entry, /url\.pathname === '\/workspace\/stores'/);
  assert.match(entry, /currentUser\(env\.DB, request\)/);
  assert.match(entry, /pageShell\('إدارة المتاجر — قبس', page\.body, page\.script\)/);
  assert.match(page, /id="dash-stores"/);
});

test('store creation and product/order views use existing tenant-scoped commerce endpoints', () => {
  assert.match(page, /\/api\/platform\/stores/);
  assert.match(page, /\/api\/platform\/stores\/\'+encodeURIComponent\(store\.id\)\+'\/products/);
  assert.match(page, /\/api\/platform\/stores\/\'+encodeURIComponent\(store\.id\)\+'\/orders/);
  assert.match(commerce, /UNIQUE \(tenant_id, slug\)/);
  assert.match(commerce, /WHERE id = \?1 AND tenant_id = \?2/);
  assert.match(commerce, /store\.createdAt/);
});

test('workspace does not enable publishing, domains or payment collection', () => {
  assert.match(page, /لا يوجد نشر أو تحصيل مدفوعات أو ربط نطاقات/);
  assert.match(page, /لا يتم شراء نطاق أو تفعيل الدفع أو نشر المتجر/);
  assert.match(page, /الدفع: غير مفعّل/);
  assert.doesNotMatch(page, /stripe|payment_intent|checkout|activatePayment/i);
});

test('commerce API remains authenticated, same-origin and tenant scoped', () => {
  assert.match(commerce, /if \(!sameOrigin\(request\)\)/);
  assert.match(commerce, /if \(!user\) return json\(\{ error: 'AUTH_REQUIRED' \}, 401\)/);
  assert.match(commerce, /const tenantId = membership\.tenant_id/);
  assert.match(commerce, /WHERE tenant_id = \?1 ORDER BY created_at DESC/);
  assert.match(commerce, /WHERE store_id = \?1 AND tenant_id = \?2/);
  assert.match(commerce, /paymentEnabled: false/);
});
