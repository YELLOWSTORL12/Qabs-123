import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

test('billing entry renders the unavailable notice instead of demo financial operations', async () => {
  const app = await readFile(new URL('../src/App.tsx', import.meta.url), 'utf8');
  const notice = await readFile(new URL('../src/components/BillingComingSoon.tsx', import.meta.url), 'utf8');
  const header = await readFile(new URL('../src/components/Header.tsx', import.meta.url), 'utf8');
  assert.match(app, /mode === 'billing' && isAuthenticated && <BillingComingSoon/);
  assert.doesNotMatch(app, /<BillingSubscriptionView/);
  assert.match(notice, /قريبًا/);
  assert.match(notice, /Coming soon/);
  assert.match(notice, /لا يمكن إجراء دفع أو استرداد/);
  assert.doesNotMatch(notice, /<button|topUpCredits|issueRefund|changeSubscriptionPlan/);
  assert.match(header, /Billing & Plans/);
  assert.match(header, /Coming soon/);
});
