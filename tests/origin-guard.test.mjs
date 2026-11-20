import test from 'node:test';
import assert from 'node:assert/strict';
import { sameOrigin as platformSameOrigin } from '../staging-worker/platform.mjs';
import { sameOrigin as commerceSameOrigin } from '../staging-worker/commerce.mjs';
import { sameOrigin as partnershipsSameOrigin } from '../staging-worker/partnerships.mjs';
import { isSameOriginRequest } from '../staging-worker/security.mjs';
import { sessionCookie } from '../staging-worker/auth.mjs';

const guards = [
  ['platform', platformSameOrigin],
  ['commerce', commerceSameOrigin],
  ['partnerships', partnershipsSameOrigin],
  ['auth entrypoint security helper', isSameOriginRequest]
];

for (const [name, guard] of guards) {
  test(`${name}: allow safe read methods without Origin`, () => {
    for (const method of ['GET', 'HEAD', 'OPTIONS']) {
      assert.equal(guard(new Request('https://staging.qabs1.store/api/test', { method })), true);
    }
  });

  test(`${name}: reject state-changing requests without Origin`, () => {
    for (const method of ['POST', 'PUT', 'PATCH', 'DELETE']) {
      assert.equal(guard(new Request('https://staging.qabs1.store/api/test', { method })), false);
    }
  });

  test(`${name}: reject cross-origin state-changing requests`, () => {
    for (const method of ['POST', 'PUT', 'PATCH', 'DELETE']) {
      assert.equal(guard(new Request('https://staging.qabs1.store/api/test', {
        method,
        headers: { origin: 'https://attacker.example' }
      })), false);
    }
  });

  test(`${name}: allow same-origin state-changing requests`, () => {
    for (const method of ['POST', 'PUT', 'PATCH', 'DELETE']) {
      assert.equal(guard(new Request('https://staging.qabs1.store/api/test', {
        method,
        headers: { origin: 'https://staging.qabs1.store' }
      })), true);
    }
  });
}

for (const [name, guard] of guards) {
  test(name + ': reject cross-site Fetch Metadata even with same-origin Origin', () => {
    for (const site of ['cross-site', 'same-site', 'none']) {
      assert.equal(guard(new Request('https://staging.qabs1.store/api/test', {
        method: 'POST',
        headers: { origin: 'https://staging.qabs1.store', 'sec-fetch-site': site }
      })), false);
    }
  });
  test(name + ': accept same-origin Fetch Metadata and exact Origin', () => {
    assert.equal(guard(new Request('https://staging.qabs1.store/api/test', {
      method: 'POST',
      headers: { origin: 'https://staging.qabs1.store', 'sec-fetch-site': 'same-origin' }
    })), true);
  });
  test(name + ': retain exact-Origin fallback when Fetch Metadata is absent', () => {
    assert.equal(guard(new Request('https://staging.qabs1.store/api/test', {
      method: 'POST', headers: { origin: 'https://staging.qabs1.store' }
    })), true);
  });
}

test('staging session cookie keeps browser CSRF protections', () => {
  const cookie = sessionCookie('synthetic-test-token');
  assert.ok(cookie.includes('; HttpOnly'));
  assert.ok(cookie.includes('; Secure'));
  assert.ok(cookie.includes('; SameSite=Lax'));
  assert.ok(cookie.includes('; Path=/'));
});
