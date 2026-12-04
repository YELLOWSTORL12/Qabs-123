import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

test('financial records have database uniqueness and conflict responses', async () => {
  const migration = await readFile('/data/0010_finance_uniqueness_20261205.sql', 'utf8');
  const handler = await readFile('/data/financeInstruments.mjs', 'utf8');
  assert.match(migration, /idx_bank_accounts_store_provider_masked/);
  assert.match(migration, /idx_payment_cards_store_provider_token/);
  assert.match(handler, /financial_instrument_exists/);
});
