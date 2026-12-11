import test from 'node:test';
import assert from 'node:assert/strict';
import { validateServiceRequestInput, validateFormationInput, validateTicketInput, createOperationsHandler } from '../infrastructure/cloudflare/worker-template/src/operations.mjs';

test('service requests validate bounded structured payloads', () => {
  assert.equal(validateServiceRequestInput({ service_key: 'company.formation', payload: { state: 'wy' } }).ok, true);
  assert.equal(validateServiceRequestInput({ service_key: 'bad key' }).ok, false);
  assert.equal(validateServiceRequestInput({ service_key: 'svc', payload: 'raw text' }).ok, false);
  assert.equal(validateServiceRequestInput({ service_key: 'svc', status: 'accepted' }, true).ok, true);
});

test('formation cases reject incomplete and invalid transitions', () => {
  assert.equal(validateFormationInput({ company_name: 'Qabs LLC', jurisdiction: 'US-WY', entity_type: 'LLC' }).ok, true);
  assert.equal(validateFormationInput({ company_name: 'Qabs LLC' }).ok, false);
  assert.equal(validateFormationInput({ status: 'unknown' }, true).ok, false);
});

test('support tickets validate safe priority values', () => {
  assert.equal(validateTicketInput({ subject: 'Need help', category: 'billing', priority: 'high' }).ok, true);
  assert.equal(validateTicketInput({ subject: 'x', category: 'billing' }).ok, false);
  assert.equal(validateTicketInput({ subject: 'Need help', category: 'billing', priority: 'critical' }).ok, false);
});

test('operations handler leaves unrelated routes untouched', async () => {
  const handler = createOperationsHandler({});
  assert.equal(await handler(new Request('https://example.test'), {}, '/stores/demo/products'), null);
});


test('partial service request updates preserve unspecified payload', () => {
  assert.equal(validateServiceRequestInput({ status: 'submitted' }, true).payload, undefined);
  assert.deepEqual(validateServiceRequestInput({ status: 'submitted', payload: { plan: 'basic' } }, true).payload, { plan: 'basic' });
  assert.deepEqual(validateServiceRequestInput({ service_key: 'store.setup' }).payload, {});
});

test('status-only patch keeps stored service request selections', async () => {
  let stored = { id: 'r1', customer_user_id: 'u1', service_key: 'store.setup', status: 'draft', payload_json: JSON.stringify({ plan: 'basic', products: ['physical'] }) };
  const db = { prepare(sql) { return { bind(...args) { return { first: async () => {
    if (sql.startsWith('SELECT * FROM service_requests')) return { ...stored };
    if (sql.startsWith('UPDATE service_requests')) { stored = { ...stored, service_key: args[0], status: args[1], payload_json: args[2], updated_at: args[3] }; return { ...stored }; }
    throw new Error('unexpected query');
  }, run: async () => ({ success: true }) }; } }; } };
  const json = (value, status = 200) => new Response(JSON.stringify(value), { status, headers: { 'Content-Type': 'application/json' } });
  const handler = createOperationsHandler({ json, readJson: request => request.json(), mutationSession: async () => ({ row: { id: 'u1', role: 'customer' } }) });
  const request = new Request('https://preview.test/services/requests/r1', { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ status: 'submitted' }) });
  const response = await handler(request, { DB: db }, '/services/requests/r1');
  assert.equal(response.status, 200);
  assert.deepEqual((await response.json()).request.payload, { plan: 'basic', products: ['physical'] });
});
