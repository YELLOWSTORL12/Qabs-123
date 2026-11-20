import test from 'node:test';
import assert from 'node:assert/strict';
import { AuthorizationError } from '../../packages/permissions/index.mjs';
import {
  ServiceRequestError,
  createServiceRequest,
  transitionServiceRequest,
} from '../../services/service-requests/index.mjs';

const customer = (id = 'user-a') => ({
  id,
  memberships: [{ tenantId: 'tenant-a', role: 'owner' }],
});
const operations = { id: 'ops-1', roles: ['operations'], memberships: [] };
const rejects = (fn, code, Type = ServiceRequestError) => assert.throws(fn, (error) => {
  assert.ok(error instanceof Type);
  assert.equal(error.code, code);
  return true;
});

test('creates a draft service request for the tenant', () => {
  const request = createServiceRequest(customer(), 'tenant-a', { serviceKey: 'formation', summary: 'LLC' }, '2026-11-09T00:00:00Z');
  assert.deepEqual({ tenantId: request.tenantId, status: request.status, requesterId: request.requesterId }, {
    tenantId: 'tenant-a', status: 'draft', requesterId: 'user-a',
  });
});

test('customer can submit their own draft', () => {
  const request = createServiceRequest(customer(), 'tenant-a', { serviceKey: 'compliance' });
  assert.equal(transitionServiceRequest(customer(), request, 'submitted').status, 'submitted');
});

test('operations can review and approve', () => {
  const draft = createServiceRequest(customer(), 'tenant-a', { serviceKey: 'stores' });
  const submitted = transitionServiceRequest(customer(), draft, 'submitted');
  const reviewed = transitionServiceRequest(operations, submitted, 'in_review');
  assert.equal(transitionServiceRequest(operations, reviewed, 'approved').status, 'approved');
});

test('customer cannot review or approve', () => {
  const draft = createServiceRequest(customer(), 'tenant-a', { serviceKey: 'formation' });
  const submitted = transitionServiceRequest(customer(), draft, 'submitted');
  rejects(() => transitionServiceRequest(customer(), submitted, 'in_review'), 'FORBIDDEN', AuthorizationError);
});

test('foreign tenant cannot access request', () => {
  const request = createServiceRequest(customer(), 'tenant-a', { serviceKey: 'formation' });
  rejects(() => transitionServiceRequest(customer('user-b'), request, 'submitted'), 'FORBIDDEN', AuthorizationError);
});

test('invalid transition is rejected', () => {
  const request = createServiceRequest(customer(), 'tenant-a', { serviceKey: 'formation' });
  rejects(() => transitionServiceRequest(customer(), request, 'approved'), 'INVALID_TRANSITION');
});
