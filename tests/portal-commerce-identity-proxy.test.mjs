import test from 'node:test';
import assert from 'node:assert/strict';
import portalWorker from '../infrastructure/cloudflare/workers/qabs-123-preview-c31cc600/worker.js';

function envWithStores(calls) {
  return {
    STORES: {
      async fetch(request) {
        const url = new URL(request.url);
        calls.push({ path: url.pathname, method: request.method, cookie: request.headers.get('cookie') });
        return Response.json({ routed: 'stores', path: url.pathname });
      }
    },
    API: { async fetch() { return Response.json({ routed: 'api' }); } },
    DIRECT_API: { async fetch() { return Response.json({ routed: 'studio' }); } }
  };
}

test('identity-link API calls are sent to the commerce worker with the Studio cookie intact', async () => {
  const calls = [];
  const env = envWithStores(calls);
  for (const path of [
    '/api/identity-link',
    '/api/identity-link/link',
    '/api/identity-link/unlink',
    '/api/auth/workspace-session'
  ]) {
    const response = await portalWorker.fetch(new Request('https://portal.qabs1.store' + path, {
      method: path.endsWith('/link') || path.endsWith('/unlink') || path.endsWith('/workspace-session') ? 'POST' : 'GET',
      headers: { cookie: '__Host-qdp_session=studio-session; qs_session=commerce-session', origin: 'https://portal.qabs1.store' },
      ...(path.endsWith('/link') || path.endsWith('/unlink') || path.endsWith('/workspace-session') ? { body: '{}' } : {})
    }), env);
    assert.equal(response.status, 200);
    assert.equal((await response.json()).routed, 'stores');
  }
  assert.equal(calls.length, 4);
  assert.ok(calls.every(x => x.cookie.includes('__Host-qdp_session=studio-session')));
});

test('commerce login routes only when portal=commerce; Studio login stays on Studio', async () => {
  const calls = [];
  const env = envWithStores(calls);
  const commerce = await portalWorker.fetch(new Request('https://portal.qabs1.store/login?portal=commerce'), env);
  assert.equal((await commerce.json()).routed, 'stores');
  assert.equal(calls[0].path, '/login');

  const studio = await portalWorker.fetch(new Request('https://portal.qabs1.store/login?portal=workspace'), env);
  assert.equal((await studio.json()).routed, 'studio');
  assert.equal(calls.length, 1);
});

test('commerce signup and recovery entry points remain explicitly scoped', async () => {
  const calls = [];
  const env = envWithStores(calls);
  for (const path of ['/signup?portal=commerce', '/forgot-password?portal=commerce']) {
    const response = await portalWorker.fetch(new Request('https://portal.qabs1.store' + path), env);
    assert.equal((await response.json()).routed, 'stores');
  }
  assert.deepEqual(calls.map(x => x.path), ['/signup', '/forgot-password']);
});


test('commerce login page assets and authentication APIs stay on the commerce worker', async () => {
  const calls = [];
  const env = envWithStores(calls);
  const referer = 'https://portal.qabs1.store/login?portal=commerce';
  for (const [path, method] of [
    ['/api/config', 'GET'],
    ['/api/auth/password-login', 'POST'],
    ['/assets/app.js', 'GET']
  ]) {
    const response = await portalWorker.fetch(new Request('https://portal.qabs1.store' + path, {
      method,
      headers: { referer, ...(method === 'POST' ? { 'content-type': 'application/json' } : {}) },
      ...(method === 'POST' ? { body: JSON.stringify({ email: 'test@example.invalid', password: 'not-a-real-password' }) } : {})
    }), env);
    assert.equal((await response.json()).routed, 'stores');
  }
  assert.deepEqual(calls.map(x => x.path), ['/api/config', '/api/auth/password-login', '/assets/app.js']);
});

test('Studio-origin API calls are not redirected to commerce by a missing commerce referer', async () => {
  const calls = [];
  const env = envWithStores(calls);
  const response = await portalWorker.fetch(new Request('https://portal.qabs1.store/api/config', {
    headers: { referer: 'https://portal.qabs1.store/studio' }
  }), env);
  assert.equal((await response.json()).routed, 'api');
  assert.equal(calls.length, 0);
});
