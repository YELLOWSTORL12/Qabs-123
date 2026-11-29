import test from 'node:test';
import assert from 'node:assert/strict';
import { isSameOriginRequest } from '../infrastructure/cloudflare/workers/qabs-isolated-staging-worker-staging/request-security.mjs';

const target = 'https://staging.qabs1.store/api/platform/requests';

test('safe read requests do not require Origin or Referer', () => {
  assert.equal(isSameOriginRequest(new Request(target, { method: 'GET' })), true);
  assert.equal(isSameOriginRequest(new Request(target, { method: 'HEAD' })), true);
});

test('state-changing requests accept an exact same-origin Origin', () => {
  assert.equal(isSameOriginRequest(new Request(target, {
    method: 'POST',
    headers: { origin: 'https://staging.qabs1.store' }
  })), true);
});

test('state-changing requests reject cross-origin and opaque Origin values', () => {
  for (const origin of ['https://attacker.example', 'null', 'https://staging.qabs1.store.evil.example']) {
    assert.equal(isSameOriginRequest(new Request(target, {
      method: 'POST',
      headers: { origin }
    })), false, origin);
  }
});

test('state-changing requests may use a same-origin Referer only when Origin is absent', () => {
  assert.equal(isSameOriginRequest(new Request(target, {
    method: 'POST',
    headers: { referer: 'https://staging.qabs1.store/login' }
  })), true);
  assert.equal(isSameOriginRequest(new Request(target, {
    method: 'POST',
    headers: {
      origin: 'https://attacker.example',
      referer: 'https://staging.qabs1.store/login'
    }
  })), false);
});

test('state-changing requests fail closed when Origin and Referer are missing or invalid', () => {
  assert.equal(isSameOriginRequest(new Request(target, { method: 'POST' })), false);
  assert.equal(isSameOriginRequest(new Request(target, {
    method: 'POST',
    headers: { referer: 'not-a-url' }
  })), false);
});
