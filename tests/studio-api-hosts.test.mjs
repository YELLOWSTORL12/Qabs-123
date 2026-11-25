import test from 'node:test';
import assert from 'node:assert/strict';
import { createStudioApi } from '../src/services/studioApi.mjs';

test('Studio API permits the dedicated preview hostname with same-origin credentials', async () => {
  const calls = [];
  const api = createStudioApi({
    locationLike: { hostname: 'preview.qabs1.store' },
    fetchImpl: async (url, options) => {
      calls.push({ url, options });
      return new Response(JSON.stringify({ id: 'preview-user', email: 'preview@example.test', csrf: 'test-csrf' }), {
        status: 200,
        headers: { 'content-type': 'application/json' }
      });
    }
  });
  const profile = await api.me();
  assert.equal(profile.id, 'preview-user');
  assert.equal(calls[0].url, '/studio/api/auth/me');
  assert.equal(calls[0].options.credentials, 'same-origin');
});

test('Studio API rejects unapproved hosts before sending a request', async () => {
  let calls = 0;
  const api = createStudioApi({
    locationLike: { hostname: 'untrusted.example' },
    fetchImpl: async () => { calls += 1; return new Response('{}'); }
  });
  await assert.rejects(api.me(), /restricted to approved same-origin QABS hosts/);
  assert.equal(calls, 0);
});
