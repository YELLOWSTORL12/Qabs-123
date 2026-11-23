import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const read = p => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
test('preview warning stays visible and explains local demo status', () => {
  const src = read('src/components/PreviewStatusBanner.tsx');
  assert.match(src, /نسخة معاينة/); assert.match(src, /تجريبية ومحفوظة في هذا المتصفح/);
  assert.match(src, /لم يكتمل الربط الخادمي الموحد/); assert.match(src, /الدفع محمي/);
});
test('local backup tools are rendered within the gated admin view', () => {
  const src = read('src/App.tsx');
  assert.match(src, /mode === 'admin' && !canAccessAdmin\(user.role\)/);
  assert.match(src, /mode === 'admin' && \([\s\S]*?<LocalBackupButton \/>/);
  assert.equal((src.match(/<LocalBackupButton \/>/g) || []).length, 1);
  assert.doesNotMatch(read('src/components/LocalBackupButton.tsx'), /fixed bottom-5/);
});
test('fee claims are qualified rather than blanket included or separate', () => {
  const landing = read('src/components/LandingView.tsx');
  assert.doesNotMatch(landing, /تشمل جميع الباقات: رسوم سكرتير/);
  assert.match(landing, /تُراجع الرسوم النهائية قبل اعتماد الطلب/);
  assert.match(landing, /رسوم الولاية التقديرية/);
  assert.match(read('src/components/Footer.tsx'), /تُراجع الرسوم النهائية قبل اعتماد الطلب/);
});
