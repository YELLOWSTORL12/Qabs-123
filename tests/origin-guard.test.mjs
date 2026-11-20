import test from 'node:test';
import assert from 'node:assert/strict';
import { sameOrigin as platformSameOrigin } from '../staging-worker/platform.mjs';
import { sameOrigin as commerceSameOrigin } from '../staging-worker/commerce.mjs';

const guards = [
  ['platform', platformSameOrigin],
  ['commerce', commerceSameOrigin]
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
