import { test } from 'node:test';
import assert from 'node:assert/strict';
import worker from '../infrastructure/cloudflare/workers/qabs-123-preview-c31cc600/worker.js';
import { classifyPreviewRequest, hasRequestsContractCollision } from '../infrastructure/cloudflare/unification/preview-router-baseline.mjs';

test('local route model matches the captured preview Worker using fake upstreams', async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async () => new Response('frontend', { headers: { 'x-mock': 'frontend' } });
  const env = { API: { fetch: async () => new Response('api', { headers: { 'x-mock': 'api' } }) } };
  try {
    const cases = [
      ['/partnerships', 'GET', 'partnerships-redirect'],
      ['/partnerships/info', 'GET', 'partnerships-redirect'],
      ['/partnerships-extra', 'GET', 'existing-frontend'],
      ['/api/requests', 'POST', 'existing-api'],
      ['/api/auth/login', 'POST', 'existing-api'],
      ['/health', 'GET', 'existing-api'],
      ['/diagnostic', 'GET', 'existing-api'],
      ['/api', 'GET', 'existing-frontend'],
      ['/studio', 'GET', 'existing-frontend'],
      ['/studio', 'HEAD', 'existing-frontend'],
      ['/studio', 'POST', 'method-not-allowed'],
    ];
    for (const [path, method, expected] of cases) {
      assert.equal(classifyPreviewRequest(path, method), expected, `${method} ${path}`);
      const response = await worker.fetch(new Request(`https://preview.qabs1.store${path}`, { method }), env);
      if (expected === 'partnerships-redirect') assert.equal(response.status, 302);
      else if (expected === 'existing-api') assert.equal(response.headers.get('x-mock'), 'api');
      else if (expected === 'existing-frontend') assert.equal(response.headers.get('x-mock'), 'frontend');
      else assert.equal(response.status, 405);
    }
  } finally { globalThis.fetch = originalFetch; }
});

test('request-contract collision is explicit and is not automatically resolved', () => {
  assert.equal(hasRequestsContractCollision('/api/requests'), true);
  assert.equal(hasRequestsContractCollision('/api/requests/other'), false);
});
