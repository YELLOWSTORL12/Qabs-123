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
