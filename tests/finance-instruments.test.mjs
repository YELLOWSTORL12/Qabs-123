import test from 'node:test';
import assert from 'node:assert/strict';
import { validateFinancialInstrumentInput } from '../infrastructure/cloudflare/worker-template/src/financeInstruments.mjs';
import { readFile } from 'node:fs/promises';

const workerIndexPath = new URL('../infrastructure/cloudflare/worker-template/src/index.mjs', import.meta.url);
const financeModulePath = new URL('../infrastructure/cloudflare/worker-template/src/financeInstruments.mjs', import.meta.url);

test('accepts a masked bank account without full account data', () => {
  const result = validateFinancialInstrumentInput({ provider: 'qabs-bank', institution_name: 'Test Bank', account_name: 'QABS Store', account_type: 'business', currency: 'sar', masked_account: '****1234' }, 'bank_account');
  assert.equal(result.ok, true);
  assert.equal(result.values.currency, 'SAR');
});

test('rejects an unmasked full bank account number', () => {
  assert.equal(validateFinancialInstrumentInput({ provider: 'bank', institution_name: 'Test', account_name: 'Store', account_type: 'business', currency: 'SAR', masked_account: '1234567890123456' }, 'bank_account').ok, false);
});

test('accepts Visa only with last4 and a provider token', () => {
  assert.equal(validateFinancialInstrumentInput({ provider: 'stripe', last4: '4242', exp_month: 12, exp_year: 2030, external_payment_method_id: 'pm_preview_123' }, 'visa_card').ok, true);
  assert.equal(validateFinancialInstrumentInput({ provider: 'stripe', last4: '4242424242424242', exp_month: 12, exp_year: 2030, external_payment_method_id: 'pm_preview_123' }).ok, false);
  assert.equal(validateFinancialInstrumentInput({ provider: 'stripe', last4: '4242', exp_month: 12, exp_year: 2030 }).ok, false);
});

test('accepts a public crypto address and rejects private-key-shaped data', () => {
  assert.equal(validateFinancialInstrumentInput({ asset_symbol: 'BTC', network: 'bitcoin', address: 'bc1qpublicaddress123' }, 'crypto_wallet').ok, true);
  assert.equal(validateFinancialInstrumentInput({ asset_symbol: 'ETH', network: 'ethereum', address: '0x' + 'a'.repeat(64) }, 'crypto_wallet').ok, false);
});

test('worker routes use finance tables and never name prohibited secrets', async () => {
  const source = await readFile(workerIndexPath, 'utf8');
  const financeSource = await readFile(financeModulePath, 'utf8');
  assert.match(source, /finance/);
  assert.match(source, /instruments/);
  for (const table of ['bank_accounts', 'payment_cards', 'crypto_wallets']) assert.match(financeSource, new RegExp(table));
  assert.doesNotMatch(source + financeSource, /card_number|cvv|private_key/i);
});


test('platform admin cannot bypass tenant scope for financial instruments', async () => {
  const { createFinancialInstrumentHandler } = await import('../infrastructure/cloudflare/worker-template/src/financeInstruments.mjs');
  const queries=[];
  const db={prepare(sql){queries.push(sql);return{bind(){return this;},async first(){return null;},async all(){return{results:[]};}};}};
  const handler=createFinancialInstrumentHandler({json:(body,status=200)=>Response.json(body,{status}),readJson:async()=>({}),mutationSession:async()=>({row:{id:'platform-admin',role:'admin'}}),currentSession:async()=>({id:'platform-admin',role:'admin'})});
  const response=await handler(new Request('https://example.test/finance',{method:'GET'}),{DB:db},'foreign-store');
  assert.equal(response.status,404);
  assert.equal(queries.length,1);
  assert.match(queries[0],/owner_user_id=\?/);
  assert.match(queries[0],/store_member_permissions/);
  assert.match(queries[0],/JOIN store_members membership ON membership.store_id=sm.store_id AND membership.user_id=sm.user_id/);
});
