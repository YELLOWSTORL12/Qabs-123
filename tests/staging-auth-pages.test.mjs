import test from 'node:test';
import assert from 'node:assert/strict';
import worker from '../qabs-isolated-staging-worker-staging/entrypoint.mjs';

const env = {
  DB: {}, ARTIFACTS: {}, QABS_STAGING_ENV: 'staging',
  QABS_STAGING_D1_UUID: 'bee3d2a1-def7-4e71-857e-3c21e42f809d',
  QABS_STAGING_D1_NAME: 'qabs-isolated-staging-db-20261110',
  QABS_STAGING_R2_BUCKET: 'qabs-isolated-staging-artifacts-20261110'
};

test('auth pages are available in Arabic RTL and preserve the staging palette', async () => {
  for (const path of ['/login', '/register', '/verify?email=test%40example.com', '/verify-email']) {
    const response = await worker.fetch(new Request(`https://staging.qabs1.store${path}`), env);
    const html = await response.text();
    assert.equal(response.status, 200, path);
    assert.match(html, /lang="ar" dir="rtl"/);
    assert.match(html, /--navy:#003f3d/);
    assert.match(html, /--gold:#d4a34d/);
  }
});

test('auth API adapter forwards the same-origin request and preserves cookies', async () => {
  const originalFetch = globalThis.fetch;
  let captured;
  globalThis.fetch = async request => {
    captured = request;
    return new Response(JSON.stringify({ user: { email: 'test@example.com' } }), {
      status: 200,
      headers: { 'content-type': 'application/json', 'set-cookie': '__Host-qabs_session=test; Path=/; Secure; HttpOnly; SameSite=Lax' }
    });
  };
  try {
    const response = await worker.fetch(new Request('https://staging.qabs1.store/api/v1/auth/login', {
      method: 'POST',
      headers: { origin: 'https://staging.qabs1.store', 'content-type': 'application/json' },
      body: JSON.stringify({ email: 'test@example.com', password: 'synthetic-password' })
    }), env);
    assert.equal(response.status, 200);
    assert.equal(new URL(captured.url).hostname, 'qabs-auth-staging-20261115.qabs1store.workers.dev');
    assert.equal(captured.headers.get('origin'), 'https://staging.qabs1.store');
    assert.match(response.headers.get('set-cookie') || '', /HttpOnly/);
  } finally {
    globalThis.fetch = originalFetch;
  }
});
