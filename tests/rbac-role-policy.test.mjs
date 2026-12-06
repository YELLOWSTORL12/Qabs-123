import test from 'node:test';
import assert from 'node:assert/strict';
import {
  SESSION_ROLE_KEYS,
  PRIVILEGED_REVIEWER_ROLES,
  isSessionRoleAllowed,
  canReviewStores
} from '../infrastructure/cloudflare/worker-template/src/rolePolicy.mjs';

test('session roles match the current D1 role catalogue', () => {
  assert.deepEqual([...SESSION_ROLE_KEYS], [
    'customer', 'owner', 'admin', 'staff', 'partner', 'store_owner', 'store_staff'
  ]);
  assert.deepEqual([...PRIVILEGED_REVIEWER_ROLES], ['owner', 'admin']);
});

test('unknown or unapproved roles are not allowed by the session policy', () => {
  for (const role of ['compliance_officer', 'super_admin', 'root', '', null, undefined]) {
    assert.equal(isSessionRoleAllowed(role), false);
    assert.equal(canReviewStores(role), false);
  }
  for (const role of SESSION_ROLE_KEYS) assert.equal(isSessionRoleAllowed(role), true);
  assert.equal(canReviewStores('owner'), true);
  assert.equal(canReviewStores('admin'), true);
  assert.equal(canReviewStores('staff'), false);
});
