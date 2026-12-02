import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

test('local-only store sections are labeled and their demo controls are not rendered', async () => {
  const src = await readFile(new URL('../src/components/PortalView.tsx', import.meta.url), 'utf8');
  for (const tab of ['pages','products','inventory','orders','customers','discounts','payments','shipping','domains','apps','analytics','settings']) {
    assert.match(src, new RegExp(`!comingSoon && activeTab === '${tab}'`));
    assert.match(src, new RegExp(`'${tab}'`));
  }
  assert.match(src, /comingSoonTabs\.has\(item\.id\)/);
  assert.match(src, /comingSoonTabs\.has\(activeTab\)/);
  assert.match(src, /store-feature-coming-soon/);
  assert.match(src, /بياناتك المحلية الموجودة لم تُحذف/);
  assert.match(src, /قد تعتمد أرقام المبيعات والطلبات على بيانات محلية تجريبية/);
});
