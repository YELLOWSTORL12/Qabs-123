import test from 'node:test';
import assert from 'node:assert/strict';
import {
  AuthorizationError,
  authorizeTenantRecord,
  canManageTenant,
  requirePrincipal,
  requireTenantMembership,
} from '../../packages/permissions/index.mjs';

const principal = (role = 'owner') => ({
  id: 'user-a',
  memberships: [{ tenantId: 'tenant-a', role }],
});

const record = { id: 'store-a', tenantId: 'tenant-a', name: 'A' };

const rejects = (fn, code) => assert.throws(fn, (error) => {
  assert.ok(error instanceof AuthorizationError);
  assert.equal(error.code, code);
  return true;
});

test('requires an authenticated principal', () => rejects(() => requirePrincipal(null), 'UNAUTHENTICATED'));
test('requires a tenant membership', () => rejects(() => requireTenantMembership(principal(), 'tenant-b'), 'FORBIDDEN'));
test('accepts an authorized tenant membership', () => {
  assert.equal(requireTenantMembership(principal('viewer'), 'tenant-a').role, 'viewer');
});
test('returns a record only inside the authorized tenant', () => {
  assert.equal(authorizeTenantRecord(principal(), 'tenant-a', record), record);
});
test('hides records from another tenant', () => {
  rejects(() => authorizeTenantRecord(principal(), 'tenant-a', { ...record, tenantId: 'tenant-b' }), 'NOT_FOUND');
});
test('owner and manager can manage a tenant', () => {
  assert.equal(canManageTenant(principal('owner'), 'tenant-a'), true);
  assert.equal(canManageTenant(principal('manager'), 'tenant-a'), true);
});
test('staff and viewer cannot manage a tenant', () => {
  assert.equal(canManageTenant(principal('staff'), 'tenant-a'), false);
  assert.equal(canManageTenant(principal('viewer'), 'tenant-a'), false);
});
