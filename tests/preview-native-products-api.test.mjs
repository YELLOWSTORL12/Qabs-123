import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { validateProductInput, validateCustomerInput } from '../infrastructure/cloudflare/worker-template/src/index.mjs';

test('product creation validates bounded title, integer price and stock', () => {
  assert.equal(validateProductInput({ title: 'Book', price_cents: 1299, stock: 4 }).ok, true);
  assert.equal(validateProductInput({ title: 'Book', price_cents: 1299, stock: 4, sku: 'QBS-01', product_type: 'physical', cost_cents: 500 }).ok, true);
  assert.equal(validateProductInput({ title: 'Book', price_cents: 1299, stock: 4, product_type: 'service' }).error, 'invalid_product_type');
  assert.equal(validateProductInput({ title: '', price_cents: 1299, stock: 4 }).error, 'invalid_product_title');
  assert.equal(validateProductInput({ title: 'Book', price_cents: -1, stock: 4 }).error, 'invalid_product_price');
  assert.equal(validateProductInput({ title: 'Book', price_cents: 1299, stock: 1.5 }).error, 'invalid_product_stock');
});

test('partial product updates reject empty payloads and invalid states', () => {
  assert.equal(validateProductInput({}, { partial: true }).error, 'empty_product_update');
  assert.equal(validateProductInput({ status: 'live' }, { partial: true }).error, 'invalid_product_status');
  assert.equal(validateProductInput({ description: 'Updated' }, { partial: true }).ok, true);
});

test('product endpoints enforce scoped store access and optimistic revision checks', async () => {
  const source = await readFile(new URL('../infrastructure/cloudflare/worker-template/src/index.mjs', import.meta.url), 'utf8');
  assert.match(source, /requireScopedStore\(request, env, storeId/);
  assert.match(source, /WHERE s\.id=\? AND \(s\.owner_user_id=\? OR EXISTS/);
  assert.match(source, /WHERE id=\? AND store_id=\? AND revision=\?/);
  assert.match(source, /product_revision_required/);
  assert.match(source, /product_revision_conflict/);
  assert.match(source, /mutationSession\(request, env\)/);
});

test('product API client sends revisions and uses same-origin Studio routes', async () => {
  const source = await readFile(new URL('../src/services/studioApi.mjs', import.meta.url), 'utf8');
  assert.match(source, /listProducts/);
  assert.match(source, /createProduct/);
  assert.match(source, /'If-Match': String\(revision\)/);
});

test('customer records validate normalized email and bounded profile fields', () => {
  const valid = validateCustomerInput({ name: 'QA Contact', email: 'QA@example.invalid', phone: '+1 555 0100', country: 'US', city: 'Austin' });
  assert.equal(valid.ok, true);
  assert.equal(valid.values.email, 'qa@example.invalid');
  assert.equal(validateCustomerInput({ name: 'QA Contact', email: 'bad-email' }).error, 'invalid_customer_email');
  assert.equal(validateCustomerInput({}, { partial: true }).error, 'empty_customer_update');
});
