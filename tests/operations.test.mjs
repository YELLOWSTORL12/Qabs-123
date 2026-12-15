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


test('billing invoices retain compatibility with the canonical legacy invoice schema', async () => {
  const queries = [];
  let bound = [];
  const db = {
    prepare(sql) {
      queries.push(sql);
      return {
        bind(...values) { bound = values; return this; },
        async all() { return { results: [{ id: 'invoice-1', customer_user_id: 'user-1', amount_minor: 12500 }] }; }
      };
    }
  };
  const handler = createOperationsHandler({
    json: (body, status = 200) => Response.json(body, { status }),
    currentSession: async () => ({ id: 'user-1', role: 'customer' }),
    mutationSession: async () => ({ row: { id: 'user-1', role: 'customer' } })
  });
  const response = await handler(
    new Request('https://example.test/billing/invoices'),
    { DB: db },
    '/billing/invoices'
  );
  assert.equal(response.status, 200);
  assert.deepEqual(bound, ['user-1']);
  assert.match(queries[0], /customer_user_id/);
  assert.match(queries[0], /amount_minor/);
  assert.match(queries[0], /WHERE customer_user_id=\\?/);
  assert.doesNotMatch(queries[0], /user_id AS customer_user_id/);
  assert.deepEqual((await response.json()).invoices[0], {
    id: 'invoice-1', customer_user_id: 'user-1', amount_minor: 12500
  });
});
