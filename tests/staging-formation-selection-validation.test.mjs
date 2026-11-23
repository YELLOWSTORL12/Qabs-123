import test from 'node:test';
import assert from 'node:assert/strict';
import { selectionFromBody } from '../infrastructure/cloudflare/workers/qabs-isolated-staging-worker-staging/formation.mjs';

const base = {
  attempt_id: '123e4567-e89b-42d3-a456-426614174000',
  entity: 'LLC',
  state: 'DE',
  company_name: 'QABS Test Holdings',
  activity: 'Software and business services',
  package: 'starter',
  addons: []
};

test('formation selection accepts LLC and preserves the selected entity', () => {
  assert.equal(selectionFromBody(base).entity, 'LLC');
});

test('formation selection accepts C-Corp and preserves the selected entity', () => {
  const selected = selectionFromBody({ ...base, entity: 'C-Corp' });
  assert.equal(selected.entity, 'C-Corp');
  assert.equal(selected.service_cents, 0);
});

test('formation selection rejects unsupported entity types and malformed fields', () => {
  assert.equal(selectionFromBody({ ...base, entity: 'S-Corp' }), null);
  assert.equal(selectionFromBody({ ...base, state: 'XX' }), null);
  assert.equal(selectionFromBody({ ...base, addons: ['unknown'] }), null);
});
