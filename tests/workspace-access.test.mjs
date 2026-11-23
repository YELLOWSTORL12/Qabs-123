import test from 'node:test';
import assert from 'node:assert/strict';
import { requiresAuthenticatedWorkspace, mapServerRole, normalizeAuthCapabilities } from '../src/utils/workspace-access.mjs';

test('all account-management modes require a verified server session', () => {
  for (const mode of ['portal', 'store_builder', 'billing', 'admin', 'template_hub']) {
    assert.equal(requiresAuthenticatedWorkspace(mode), true, mode);
  }
  assert.equal(requiresAuthenticatedWorkspace('landing'), false);
});

test('legacy admin strings never become super_admin in the client', () => {
  assert.equal(mapServerRole('super_admin'), 'super_admin');
  assert.equal(mapServerRole('admin'), 'merchant');
  assert.equal(mapServerRole('support_agent'), 'support_agent');
  assert.equal(mapServerRole('compliance_officer'), 'compliance_officer');
  assert.equal(mapServerRole('unknown'), 'merchant');
});

test('auth capabilities fail closed unless the server explicitly enables them', () => {
  assert.deepEqual(normalizeAuthCapabilities(null), { registration: false, passwordRecovery: false, loaded: true });
  assert.deepEqual(normalizeAuthCapabilities({ registration: true, passwordRecovery: true }), { registration: true, passwordRecovery: true, loaded: true });
  assert.deepEqual(normalizeAuthCapabilities({ registration: 'true', passwordRecovery: 1 }), { registration: false, passwordRecovery: false, loaded: true });
});
