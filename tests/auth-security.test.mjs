import test from 'node:test';
import assert from 'node:assert/strict';
import {
  normalizeEmail,
  validateCredentials,
  parseCookies,
  sessionCookie,
  hashPassword,
  verifyPassword
} from '../infrastructure/cloudflare/workers/qabs-isolated-staging-worker-staging/auth.mjs';

test('email normalization is case-insensitive and trims whitespace', () => {
  assert.equal(normalizeEmail('  USER@Example.COM  '), 'user@example.com');
  assert.equal(normalizeEmail(null), '');
});

test('credentials enforce email format and password length bounds', () => {
  assert.equal(validateCredentials('bad-email', 'long-enough-password').error, 'INVALID_EMAIL');
  assert.equal(validateCredentials('user@example.com', 'short').error, 'INVALID_PASSWORD');
  assert.equal(validateCredentials('user@example.com', 'x'.repeat(129)).error, 'INVALID_PASSWORD');
  assert.equal(validateCredentials(' USER@example.com ', 'correct-horse-battery').email, 'user@example.com');
});

test('session cookie has HttpOnly, Secure, SameSite=Lax and root path', () => {
  const cookie = sessionCookie('opaque-token');
  assert.match(cookie, /HttpOnly/);
  assert.match(cookie, /Secure/);
  assert.match(cookie, /SameSite=Lax/);
  assert.match(cookie, /Path=\//);
  assert.match(cookie, /Max-Age=86400/);
  assert.doesNotMatch(cookie, /Domain=/i);
});

test('logout cookie expires immediately', () => {
  assert.match(sessionCookie('', 0), /Max-Age=0/);
});

test('cookie parser safely extracts session and ignores malformed encoding', () => {
  assert.equal(parseCookies('other=x; qabs_staging_session=abc%2D123').qabs_staging_session, 'abc-123');
  assert.equal(parseCookies('qabs_staging_session=%E0%A4%A').qabs_staging_session, undefined);
});

test('password hashes are salted, non-reversible, and verify correctly', async () => {
  const first = await hashPassword('correct-horse-battery');
  const second = await hashPassword('correct-horse-battery');
  assert.notEqual(first, second);
  assert.match(first, /^pbkdf2\$100000\$/);
  assert.equal(await verifyPassword('correct-horse-battery', first), true);
  assert.equal(await verifyPassword('incorrect-password', first), false);
});
