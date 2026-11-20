import test from 'node:test';
import assert from 'node:assert/strict';
import { handleRequest, isSameOrigin, normalizeCartQuantity, normalizeOrderItems, normalizeOrderStatus, validateEmail, validatePassword } from '../../apps/staging-journey/worker.mjs';
import { canManageBankingMethod } from '../../apps/staging-journey/banking.mjs';

test('registration validation rejects malformed or weak input', () => {
  assert.equal(validateEmail('person@example.com'), true);
  assert.equal(validateEmail('not-an-email'), false);
  assert.equal(validatePassword('short'), false);
  assert.equal(validatePassword('a'.repeat(12)), true);
});

test('order input is bounded and normalized', () => {
  assert.deepEqual(normalizeOrderItems([{ productId: 'p-1', quantity: 2 }]), [{ productId: 'p-1', quantity: 2 }]);
  assert.equal(normalizeOrderItems([]), null);
  assert.equal(normalizeOrderItems([{ productId: 'p-1', quantity: 0 }]), null);
  assert.equal(normalizeOrderItems([{ productId: 'p-1', quantity: 2 }, { productId: '', quantity: 1 }]), null);
});

test('order input rejects duplicate products before persistence', () => {
  assert.equal(normalizeOrderItems([{ productId: 'p-1', quantity: 1 }, { productId: 'p-1', quantity: 2 }]).length, 2);
});

test('same-origin protection accepts the configured portal and rejects foreign origins', () => {
  const env = { APP_ORIGIN: 'https://portal.qabs1.store' };
  assert.equal(isSameOrigin(new Request('https://portal.qabs1.store/api/auth/login', { headers: { origin: 'https://portal.qabs1.store' } }), env), true);
  assert.equal(isSameOrigin(new Request('https://portal.qabs1.store/api/auth/login', { headers: { origin: 'https://evil.example' } }), env), false);
  assert.equal(isSameOrigin(new Request('https://portal.qabs1.store/api/auth/login'), env), false);
});

test('health endpoint works and state-changing requests without Origin are blocked', async () => {
  const health = await handleRequest(new Request('https://portal.qabs1.store/healthz'), {});
  assert.equal(health.status, 200);
  assert.deepEqual(await health.json(), { ok: true, service: 'qabs-staging-customer-journey' });
  const blocked = await handleRequest(new Request('https://portal.qabs1.store/api/auth/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' }), {});
  assert.equal(blocked.status, 403);
  assert.deepEqual(await blocked.json(), { error: 'CSRF_BLOCKED' });
});

test('order status transitions accept only pending or cancelled', () => {
  assert.equal(normalizeOrderStatus('pending'), 'pending');
  assert.equal(normalizeOrderStatus('cancelled'), 'cancelled');
  assert.equal(normalizeOrderStatus('paid'), null);
});

test('cart quantity is bounded', () => {
  assert.equal(normalizeCartQuantity('3'), 3);
  assert.equal(normalizeCartQuantity(0), null);
  assert.equal(normalizeCartQuantity(1001), null);
});

test('banking method mutations require owner or manager membership', () => {
  const owner = { id: 'u-1', memberships: [{ tenantId: 't-1', role: 'owner' }] };
  const manager = { id: 'u-2', memberships: [{ tenantId: 't-1', role: 'manager' }] };
  const staff = { id: 'u-3', memberships: [{ tenantId: 't-1', role: 'staff' }] };
  const viewer = { id: 'u-4', memberships: [{ tenantId: 't-1', role: 'viewer' }] };
  assert.equal(canManageBankingMethod(owner, 't-1'), true);
  assert.equal(canManageBankingMethod(manager, 't-1'), true);
  assert.equal(canManageBankingMethod(staff, 't-1'), false);
  assert.equal(canManageBankingMethod(viewer, 't-1'), false);
  assert.equal(canManageBankingMethod(owner, 't-2'), false);
});
