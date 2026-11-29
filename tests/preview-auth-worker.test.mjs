import test from 'node:test';
import assert from 'node:assert/strict';
import { hashPassword, verifyPassword, normalizeEmail, validateRegistration, sessionCookie } from '../infrastructure/cloudflare/worker-template/src/index.mjs';

test('preview auth normalizes email and enforces individual registration fields', () => {
  assert.equal(normalizeEmail('  USER@Example.COM '), 'user@example.com');
  assert.equal(normalizeEmail('not-an-email'), '');
  assert.deepEqual(validateRegistration({ email: 'USER@example.com', password: 'correct-horse-123', displayName: 'QABS Customer', businessName: null, businessType: 'individual' }), { ok: true, email: 'user@example.com', displayName: 'QABS Customer', businessName: null, businessType: 'individual', password: 'correct-horse-123' });
  assert.equal(validateRegistration({ email: 'user@example.com', password: 'short', displayName: 'A', businessName: null }).ok, false);
  assert.equal(validateRegistration({ email: 'user@example.com', password: 'correct-horse-123', displayName: 'Customer', businessName: null, businessType: 'registered_company' }).ok, false);
});

test('preview auth password hashes are salted and verified without storing plaintext', async () => {
  const first = await hashPassword('correct-horse-123');
  const second = await hashPassword('correct-horse-123');
  assert.notEqual(first, second);
  assert.match(first, /^pbkdf2-sha256\\$100000\\$/);
  assert.equal(await verifyPassword('correct-horse-123', first), true);
  assert.equal(await verifyPassword('wrong-password', first), false);
});

test('preview session cookie is secure, httpOnly and host-only', () => {
  const cookie = sessionCookie('opaque-token', { SESSION_COOKIE_NAME: 'qabs_preview_session' });
  assert.match(cookie, /HttpOnly/);
  assert.match(cookie, /Secure/);
  assert.match(cookie, /SameSite=Lax/);
  assert.match(cookie, /Path=\\//);
  assert.doesNotMatch(cookie, /Domain=/i);
});
