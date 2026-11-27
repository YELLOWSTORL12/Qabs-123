import test from 'node:test';
import assert from 'node:assert/strict';
import { onRequest } from '../functions/studio/api/[[path]].js';

test('Studio API proxy permits tenant-scoped store config PATCH and forwards CSRF', async () => {
  const originalFetch = globalThis.fetch;
  let upstreamRequest;
  globalThis.fetch = async request => {
    upstreamRequest = request;
    return Response.json({ ok: true }, { status: 200 });
  };
  try {
    const request = new Request('https://staging.qabs1.store/studio/api/platform/stores/store_123/config?view=full', {
      method: 'PATCH',
      headers: {
        origin: 'https://staging.qabs1.store',
        cookie: '__Host-qabs_csrf=csrf-test; qabs_session=session-test',
        'x-csrf-token': 'csrf-test',
        'content-type': 'application/json'
      },
      body: JSON.stringify({ currency: 'USD' })
    });
    const response = await onRequest({ request, env: {} });
    assert.equal(response.status, 200);
    assert.equal(response.headers.get('cache-control'), 'no-store');
    assert.equal(upstreamRequest.method, 'PATCH');
    assert.equal(new URL(upstreamRequest.url).pathname, '/api/platform/stores/store_123/config');
    assert.equal(new URL(upstreamRequest.url).search, '?view=full');
    assert.equal(upstreamRequest.headers.get('x-csrf-token'), 'csrf-test');
    assert.equal(upstreamRequest.headers.get('origin'), 'https://staging.qabs1.store');
    assert.deepEqual(await upstreamRequest.json(), { currency: 'USD' });
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('Studio API proxy permits store list/create and supported store subresources only', async () => {
  const originalFetch = globalThis.fetch;
  const seen = [];
  globalThis.fetch = async request => {
    seen.push(request);
    return Response.json({ ok: true });
  };
  try {
    for (const [path, method] of [
      ['/studio/api/platform/stores', 'GET'],
      ['/studio/api/platform/stores', 'POST'],
      ['/studio/api/platform/stores/store_123', 'GET'],
      ['/studio/api/platform/stores/store_123/products', 'POST'],
      ['/studio/api/platform/stores/store_123/orders', 'GET'],
      ['/studio/api/platform/stores/store_123/config', 'GET']
    ]) {
      const response = await onRequest({ request: new Request('https://staging.qabs1.store' + path, { method }), env: {} });
      assert.equal(response.status, 200, path + ' ' + method);
    }
    assert.equal(seen.length, 6);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('Studio API proxy rejects unsupported routes and methods before upstream fetch', async () => {
  const originalFetch = globalThis.fetch;
  let called = false;
  globalThis.fetch = async () => { called = true; return Response.json({ ok: true }); };
  try {
    const unsupported = await onRequest({
      request: new Request('https://staging.qabs1.store/studio/api/platform/stores/store_123/secrets', { method: 'GET' }),
      env: {}
    });
    assert.equal(unsupported.status, 404);
    assert.deepEqual(await unsupported.json(), { error: 'ROUTE_NOT_ALLOWED' });

    const unsupportedMethod = await onRequest({
      request: new Request('https://staging.qabs1.store/studio/api/platform/stores/store_123/config', { method: 'DELETE' }),
      env: {}
    });
    assert.equal(unsupportedMethod.status, 405);
    assert.deepEqual(await unsupportedMethod.json(), { error: 'METHOD_NOT_ALLOWED' });
    assert.equal(called, false);
  } finally {
    globalThis.fetch = originalFetch;
  }
});
