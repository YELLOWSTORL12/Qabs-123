import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const banner = await readFile(new URL('../src/components/PreviewStatusBanner.tsx', import.meta.url), 'utf8');

test('preview banner separates server session protection from local demo business records', () => {
  assert.match(banner, /بيانات المتاجر والمنتجات والطلبات تجريبية ومحفوظة في هذا المتصفح/);
  assert.match(banner, /تسجيل الدخول منفصل عنها/);
  assert.match(banner, /لم يكتمل الربط الخادمي الموحد للعملاء والبيانات/);
  assert.match(banner, /Sign-in is separate/);
  assert.match(banner, /demo records saved in this browser/);
});

test('preview banner does not falsely claim server authentication is absent', () => {
  assert.doesNotMatch(banner, /لا توجد مصادقة أو قاعدة بيانات خادم/);
  assert.doesNotMatch(banner, /no server authentication/);
});
