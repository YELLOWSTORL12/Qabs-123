import test from 'node:test';
import assert from 'node:assert/strict';
import { hasValidCsrf, csrfCookie } from '../infrastructure/cloudflare/workers/qabs-isolated-staging-worker-staging/entrypoint.mjs';

const token = '123e4567-e89b-42d3-a456-426614174000';

test('CSRF contract accepts only matching host-prefixed cookie and request header', () => {
  const request = new Request('https://staging.example.invalid/api/platform/requests', {
    method: 'POST',
    headers: { cookie: `__Host-qabs_csrf=${token}`, 'x-csrf-token': token }
  });
  assert.equal(hasValidCsrf(request), true);
});

test('CSRF contract rejects missing, mismatched, malformed and duplicate tokens', () => {
  const cases = [
    new Request('https://staging.example.invalid/api/test', { method: 'POST' }),
    new Request('https://staging.example.invalid/api/test', { method: 'POST', headers: { cookie: `__Host-qabs_csrf=${token}`, 'x-csrf-token': 'different-token-value-123456' } }),
    new Request('https://staging.example.invalid/api/test', { method: 'POST', headers: { cookie: '__Host-qabs_csrf=short', 'x-csrf-token': 'short' } }),
    new Request('https://staging.example.invalid/api/test', { method: 'POST', headers: { cookie: `__Host-qabs_csrf=${token}; __Host-qabs_csrf=${token}`, 'x-csrf-token': token } })
  ];
  for (const request of cases) assert.equal(hasValidCsrf(request), false);
});

test('CSRF cookie uses the __Host prefix, Secure, Path=/ and SameSite=Strict', () => {
  const cookie = csrfCookie(token);
  assert.match(cookie, /^__Host-qabs_csrf=/);
  assert.match(cookie, /; Path=\//);
  assert.match(cookie, /; Secure/);
  assert.match(cookie, /; SameSite=Strict/);
  assert.doesNotMatch(cookie, /Domain=/i);
});
