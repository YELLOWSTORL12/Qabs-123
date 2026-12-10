import test from 'node:test';
import assert from 'node:assert/strict';
import { parseAuthAction, validAuthToken } from '../src/services/authLinks.mjs';
test('parses the two supported fragment routes without sending tokens to the server', () => {
  const token='a'.repeat(64);
  assert.deepEqual(parseAuthAction('#/verify-email/'+token),{type:'verify',token});
  assert.deepEqual(parseAuthAction('#/reset-password/'+token),{type:'reset',token});
  assert.equal(parseAuthAction('#/home'),null);
  assert.equal(parseAuthAction(undefined),null);
});
test('invalid and incomplete links remain recognizable but cannot be submitted', () => {
  for (const value of ['', 'g'.repeat(64), 'a'.repeat(63), 'a'.repeat(64)+'/more', 'a'.repeat(64)+'?q=x']) {
    const action=parseAuthAction('#/verify-email/'+value);
    assert.equal(action.type,'verify');
    assert.equal(validAuthToken(action.token),false);
  }
  assert.equal(validAuthToken('A'.repeat(64)),true);
});
