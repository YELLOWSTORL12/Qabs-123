import test from 'node:test';
import assert from 'node:assert/strict';
import { onRequest } from '../functions/studio/api/[[path]].js';

test('same-origin unique Pages preview requests are normalized to the isolated Worker origin', async () => {
  let forwardedOrigin = '';
  let forwardedPath = '';
  const request = new Request('https://36f14aaf.qabs-portal-preview.pages.dev/studio/api/auth/login', {
    method: 'POST',
    headers: {
      Origin: 'https://36f14aaf.qabs-portal-preview.pages.dev',
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({ email: 'preview@example.test', password: 'not-a-real-password' })
  });
  const response = await onRequest({
    request,
    env: {
      STUDIO_API: {
        fetch: async upstream => {
          forwardedOrigin = upstream.headers.get('Origin');
          forwardedPath = new URL(upstream.url).pathname;
          return Response.json({ ok: true });
        }
      }
    }
  });
  assert.equal(response.status, 200);
  assert.equal(forwardedOrigin, 'https://preview.qabs1.store');
  assert.equal(forwardedPath, '/studio/api/auth/login');
});

test('cross-origin Pages preview requests are rejected before reaching the Studio Worker', async () => {
  let called = false;
  const response = await onRequest({
    request: new Request('https://36f14aaf.qabs-portal-preview.pages.dev/studio/api/auth/login', {
      method: 'POST',
      headers: { Origin: 'https://attacker.example', 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'preview@example.test', password: 'not-a-real-password' })
    }),
    env: { STUDIO_API: { fetch: async () => { called = true; return Response.json({ ok: true }); } } }
  });
  assert.equal(response.status, 403);
  assert.deepEqual(await response.json(), { error: 'origin_rejected' });
  assert.equal(called, false);
});
