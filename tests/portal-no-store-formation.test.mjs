import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
test('no-store workspace allows formation without pretending local data is real', () => {
  const source = readFileSync(new URL('../src/components/PortalView.tsx', import.meta.url), 'utf8');
  const section = source.slice(source.indexOf('  if (!currentStore) {'), source.indexOf('  const totalCostValue'));
  assert.match(section, /onClick=\{onOpenFormationModal\}/);
  assert.match(section, /onClick=\{onOpenStoreModal\}/);
  assert.match(section, /هذه البيانات محلية وليست طلبات حقيقية/);
});
