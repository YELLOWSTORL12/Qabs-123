import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const banner = await readFile(new URL('../src/components/PreviewStatusBanner.tsx', import.meta.url), 'utf8');

test('workspace banner distinguishes server session protection from local demo records', () => {
  assert.match(banner, /بيانات المتاجر والمنتجات والطلبات المعروضة تجريبية ومحفوظة محلياً/);
  assert.match(banner, /تسجيل الدخول وحماية الجلسة منفصلان عن بيانات التشغيل/);
  assert.match(banner, /لم يكتمل بعد ربط المنتجات والطلبات والعملاء بقاعدة بيانات خادمية موحدة/);
  assert.match(banner, /Authentication\/session protection is separate from operational data/);
  assert.match(banner, /Local demo records/);
});

test('workspace banner does not falsely claim there is no server authentication', () => {
  assert.doesNotMatch(banner, /لا توجد مصادقة أو قاعدة بيانات خادم/);
  assert.doesNotMatch(banner, /no server authentication/);
});
