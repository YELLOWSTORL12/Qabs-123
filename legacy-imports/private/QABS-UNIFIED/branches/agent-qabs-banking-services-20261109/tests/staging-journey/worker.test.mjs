import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeOrderItems, validateEmail, validatePassword } from '../../apps/staging-journey/worker.mjs';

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
