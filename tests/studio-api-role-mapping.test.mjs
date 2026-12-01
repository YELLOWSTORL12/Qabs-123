import test from 'node:test';
import assert from 'node:assert/strict';
import { mapServerRole } from '../src/services/studioApi.mjs';

test('maps every persisted D1 role to its matching least-privilege UI role', () => {
  const expected = {
    owner: 'super_admin',
    admin: 'admin',
    staff: 'staff',
    customer: 'customer',
    partner: 'partner',
    store_owner: 'store_owner',
    store_staff: 'store_staff'
  };
  for (const [serverRole, uiRole] of Object.entries(expected)) {
    assert.equal(mapServerRole(serverRole), uiRole, serverRole);
  }
});

test('unknown and unpersisted roles fail closed instead of becoming a capability', () => {
  for (const role of [undefined, null, '', 'Admin', 'compliance_officer', 'support_agent', 'merchant', 'super_admin', 'administrator']) {
    assert.equal(mapServerRole(role), null, String(role));
  }
});
