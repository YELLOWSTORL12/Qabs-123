import test from 'node:test';
import assert from 'node:assert/strict';
import { authorizeSubscriptionAdmin, normalizeSubscriptionRecord, projectSubscriptionForAdmin, SubscriptionContractError, transitionSubscriptionForAdmin } from '../../services/subscriptions/admin-contract.mjs';

const record = {
  subscriptionId: 'sub_local_1', tenantId: 't-1', planCode: 'synthetic-basic', status: 'trialing', revision: 'r-1',
  currentPeriodEnd: '2026-12-01T00:00:00.000Z', cancelAtPeriodEnd: false, createdAt: '2026-11-01T00:00:00.000Z', updatedAt: '2026-11-01T00:00:00.000Z',
};
const owner = { id: 'u-owner', memberships: [{ tenantId: 't-1', role: 'owner' }] };
const manager = { id: 'u-manager', memberships: [{ tenantId: 't-1', role: 'manager' }] };
const member = { id: 'u-member', memberships: [{ tenantId: 't-1', role: 'member' }] };
const operations = { id: 'u-ops', globalRoles: ['operations'], memberships: [] };

test('subscription admin contract is tenant-scoped and least-privilege', () => {
  assert.equal(authorizeSubscriptionAdmin(owner, 't-1').role, 'owner');
  assert.equal(authorizeSubscriptionAdmin(manager, 't-1').role, 'manager');
  assert.equal(authorizeSubscriptionAdmin(operations, 't-1').role, 'operations');
  assert.throws(() => authorizeSubscriptionAdmin(member, 't-1'), /FORBIDDEN/);
  assert.throws(() => authorizeSubscriptionAdmin({ id: 'u-staff', memberships: [{ tenantId: 't-1', role: 'staff' }] }, 't-1'), /FORBIDDEN/);
  assert.throws(() => authorizeSubscriptionAdmin(owner, 't-2'), /FORBIDDEN/);
});

test('admin projection is allowlisted and provider metadata-free', () => {
  const projected = projectSubscriptionForAdmin(owner, record);
  assert.equal(projected.subscriptionId, 'sub_local_1');
  assert.equal('providerCustomerId' in projected, false);
  assert.equal('paymentMethodId' in projected, false);
  assert.equal('apiKey' in projected, false);
  assert.throws(() => projectSubscriptionForAdmin(owner, { ...record, providerCustomerId: 'cus_secret' }), /INVALID_SUBSCRIPTION/);
  assert.throws(() => normalizeSubscriptionRecord({ ...record, secret: 'probe' }), /INVALID_SUBSCRIPTION/);
});

test('subscription transitions enforce role, stale revision, and explicit matrix', () => {
  const canceled = transitionSubscriptionForAdmin(owner, record, { expectedRevision: 'r-1', nextStatus: 'canceled', now: '2026-11-02T00:00:00.000Z' });
  assert.equal(canceled.status, 'canceled');
  assert.equal(canceled.cancelAtPeriodEnd, true);
  assert.throws(() => transitionSubscriptionForAdmin(owner, record, { expectedRevision: 'old', nextStatus: 'canceled', now: '2026-11-02T00:00:00.000Z' }), /STALE_REVISION/);
  assert.throws(() => transitionSubscriptionForAdmin(owner, record, { expectedRevision: 'r-1', nextStatus: 'active', now: '2026-11-02T00:00:00.000Z' }), /FORBIDDEN/);
  assert.throws(() => transitionSubscriptionForAdmin(operations, { ...record, status: 'canceled' }, { expectedRevision: 'r-1', nextStatus: 'active', now: '2026-11-02T00:00:00.000Z' }), /INVALID_TRANSITION/);
});
