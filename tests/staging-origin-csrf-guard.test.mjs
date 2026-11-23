import test from 'node:test';
import assert from 'node:assert/strict';
import { isSameOriginMutation } from '../infrastructure/cloudflare/workers/qabs-isolated-staging-worker-staging/request-security.mjs';

test('same-origin browser writes are accepted', () => {
  const request = new Request('https://staging.example/api/platform/requests', { method: 'POST', headers: { origin: 'https://staging.example' } });
  assert.equal(isSameOriginMutation(request), true);
});

test('cross-origin and Origin-less writes are rejected', () => {
  const cross = new Request('https://staging.example/api/platform/requests', { method: 'POST', headers: { origin: 'https://attacker.example' } });
  const missing = new Request('https://staging.example/api/platform/requests', { method: 'POST' });
  assert.equal(isSameOriginMutation(cross), false);
  assert.equal(isSameOriginMutation(missing), false);
});

test('safe reads remain valid when browsers omit Origin', () => {
  const request = new Request('https://staging.example/api/platform/requests');
  assert.equal(isSameOriginMutation(request), true);
});
