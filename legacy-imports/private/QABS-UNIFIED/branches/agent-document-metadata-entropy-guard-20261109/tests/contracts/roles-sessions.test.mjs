import test from 'node:test';
import assert from 'node:assert/strict';
import { canManageTenant, isOperationsPrincipal, normalizeTenantRole, requireTenantMembership } from '../../packages/permissions/index.mjs';
import { SESSION_TRANSPORT, expiredSessionCookie, sessionCookie, sessionTokenFromRequest } from '../../packages/session-contract/index.mjs';

test('canonical tenant roles preserve legacy staff/viewer compatibility', () => {
  assert.equal(normalizeTenantRole('owner'), 'owner');
  assert.equal(normalizeTenantRole('manager'), 'manager');
  assert.equal(normalizeTenantRole('member'), 'member');
  assert.equal(normalizeTenantRole('staff'), 'member');
  assert.equal(normalizeTenantRole('viewer'), 'member');
  const legacy = { id: 'u-1', memberships: [{ tenantId: 't-1', role: 'staff' }] };
  assert.equal(requireTenantMembership(legacy, 't-1').canonicalRole, 'member');
  assert.equal(canManageTenant(legacy, 't-1'), false);
});

test('legacy role selectors do not collapse staff and viewer permissions', () => {
  const viewer = { id: 'u-viewer', memberships: [{ tenantId: 't-1', role: 'viewer' }] };
  const staff = { id: 'u-staff', memberships: [{ tenantId: 't-1', role: 'staff' }] };
  assert.throws(() => requireTenantMembership(viewer, 't-1', new Set(['staff'])), /FORBIDDEN/);
  assert.throws(() => requireTenantMembership(staff, 't-1', new Set(['viewer'])), /FORBIDDEN/);
  assert.equal(requireTenantMembership(viewer, 't-1', new Set(['member'])).canonicalRole, 'member');
});

test('owner and manager manage tenant while member does not', () => {
  assert.equal(canManageTenant({ id: 'o', memberships: [{ tenantId: 't', role: 'owner' }] }, 't'), true);
  assert.equal(canManageTenant({ id: 'm', memberships: [{ tenantId: 't', role: 'manager' }] }, 't'), true);
  assert.equal(canManageTenant({ id: 'u', memberships: [{ tenantId: 't', role: 'member' }] }, 't'), false);
});

test('operations role accepts canonical globalRoles and legacy roles', () => {
  assert.equal(isOperationsPrincipal({ id: 'o', globalRoles: ['operations'] }), true);
  assert.equal(isOperationsPrincipal({ id: 'a', roles: ['admin'] }), true);
  assert.equal(isOperationsPrincipal({ id: 'm', memberships: [{ tenantId: 't', role: 'manager' }] }), false);
});

test('session contract keeps secure cookie transport and optional local bearer compatibility', () => {
  assert.equal(SESSION_TRANSPORT, 'secure-cookie');
  const token = 'a'.repeat(43);
  const request = new Request('https://local.test', { headers: { cookie: sessionCookie(token) } });
  assert.equal(sessionTokenFromRequest(request), token);
  assert.equal(sessionTokenFromRequest(new Request('https://local.test', { headers: { authorization: `Bearer ${token}` } })), null);
  assert.equal(sessionTokenFromRequest(new Request('https://local.test', { headers: { authorization: `Bearer ${token}` } }), { allowBearer: true }), token);
  assert.match(expiredSessionCookie(), /Max-Age=0/);
});
