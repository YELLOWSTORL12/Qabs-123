import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const banner = await readFile(new URL('../src/components/PreviewStatusBanner.tsx', import.meta.url), 'utf8');

test('preview banner identifies server-backed store drafts separately from local commerce data', () => {
  assert.match(banner, /مسودات المتاجر تُحفظ ضمن مساحات العمل في قاعدة بيانات المعاينة/);
  assert.match(banner, /المنتجات والطلبات والعملاء ما زالت بيانات تجريبية محلية/);
  assert.match(banner, /Store drafts are saved to Preview workspaces/);
  assert.match(banner, /products\/orders\/customers\/invoices are not server-connected/);
});

test('preview banner does not claim domains, storefront publishing, or payments are active', () => {
  assert.match(banner, /لم يتم حجز نطاقات أو نشر واجهات متاجر/);
  assert.match(banner, /payments remain disabled/);
});
