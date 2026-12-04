import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const migrationPath = new URL('../migrations/0010_finance_uniqueness_20261205.sql', import.meta.url);
const financeModulePath = new URL('../infrastructure/cloudflare/worker-template/src/financeInstruments.mjs', import.meta.url);

test('financial records have database uniqueness and conflict responses', async () => {
  const migration = await readFile(migrationPath, 'utf8');
  const handler = await readFile(financeModulePath, 'utf8');
  assert.match(migration, /idx_bank_accounts_store_provider_masked/);
  assert.match(migration, /idx_payment_cards_store_provider_token/);
  assert.match(handler, /financial_instrument_exists/);
});
