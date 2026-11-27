import test from 'node:test';
import assert from 'node:assert/strict';
import { onRequest as storefrontEditor } from '../functions/studio/storefront-editor/[[path]].js';
import { onRequest as studioAssets } from '../functions/studio/storefront-assets/[[path]].js';
import { onRequest as studioCatalog } from '../functions/studio/templates/catalog.js';
import { onRequest as rootAssets } from '../functions/storefront-assets/[[path]].js';
import { onRequest as storefront } from '../functions/storefront/[[path]].js';
import { onRequest as rootCatalog } from '../functions/templates/catalog.js';
import { onRequest as storeContent } from '../functions/api/store-content/[[path]].js';
import { onRequest as storeDrafts } from '../functions/api/store-drafts/[[path]].js';

function stub(status = 200) {
  const calls = [];
  return {
    calls,
    env: { STUDIO_API: { fetch: async request => {
      calls.push({
        url: request.url,
        method: request.method,
        cookie: request.headers.get('cookie'),
        origin: request.headers.get('origin'),
        body: ['GET', 'HEAD'].includes(request.method) ? null : await request.clone().text()
      });
      return new Response('upstream', { status, headers: { 'content-type': 'text/plain' } });
    } } }
  };
}

test('Studio editor, asset and catalog routes use the workspace alias to avoid legacy Studio redirects', async () => {
  for (const [handler, path, expected] of [
    [storefrontEditor, '/studio/storefront-editor/qabs-fashion?draft=123', '/workspace/storefront-editor/qabs-fashion'],
    [studioAssets, '/studio/storefront-assets/editor.js?rev=1', '/workspace/storefront-assets/editor.js'],
    [studioCatalog, '/studio/templates/catalog?lang=ar', '/workspace/templates/catalog']
  ]) {
    const { env, calls } = stub();
    const request = new Request(`https://preview.qabs1.store${path}`, {
      headers: {
        cookie: '__Host-qdp_session=synthetic-session',
        origin: 'https://preview.qabs1.store'
      }
    });
    const response = await handler({ request, env });
    const forwarded = new URL(calls[0].url);
    assert.equal(forwarded.pathname, expected);
    assert.equal(forwarded.search, new URL(request.url).search);
    assert.equal(calls[0].cookie, '__Host-qdp_session=synthetic-session');
    assert.equal(calls[0].origin, 'https://preview.qabs1.store');
    assert.equal(response.status, 200);
    assert.equal(response.headers.get('cache-control'), 'no-store');
    assert.equal(response.headers.get('x-content-type-options'), 'nosniff');
  }
});

test('root storefront, asset and catalog routes use the workspace alias and preserve query strings', async () => {
  for (const [handler, path, expected] of [
    [rootAssets, '/storefront-assets/editor.js?rev=1', '/workspace/storefront-assets/editor.js'],
    [storefront, '/storefront/qabs-fashion?lang=ar', '/workspace/storefront/qabs-fashion'],
    [rootCatalog, '/templates/catalog?lang=ar', '/workspace/templates/catalog']
  ]) {
    const { env, calls } = stub();
    const request = new Request(`https://preview.qabs1.store${path}`);
    const response = await handler({ request, env });
    const forwarded = new URL(calls[0].url);
    assert.equal(forwarded.pathname, expected);
    assert.equal(forwarded.search, new URL(request.url).search);
    assert.equal(response.status, 200);
  }
});

test('studio route rewriting rejects requests outside its mounted prefix', async () => {
  const { env, calls } = stub();
  const response = await storefrontEditor({
    request: new Request('https://preview.qabs1.store/not-a-studio-route'),
    env
  });
  assert.equal(response.status, 404);
  assert.equal(calls.length, 0);
});

test('root store-content and store-drafts routes preserve session, Origin, method and body', async () => {
  const id = '123e4567-e89b-12d3-a456-426614174000';
  const { env, calls } = stub();
  const body = JSON.stringify({ revision: 0, config: { nameAr: 'متجر اختبار' } });
  const response = await storeContent({
    request: new Request(`https://preview.qabs1.store/api/store-content/${id}?v=1`, {
      method: 'PUT',
      headers: {
        cookie: '__Host-qdp_session=synthetic-session',
        origin: 'https://preview.qabs1.store',
        'content-type': 'application/json'
      },
      body
    }),
    env
  });
  assert.equal(new URL(calls[0].url).pathname, `/studio/api/store-content/${id}`);
  assert.equal(new URL(calls[0].url).search, '?v=1');
  assert.equal(calls[0].method, 'PUT');
  assert.equal(calls[0].cookie, '__Host-qdp_session=synthetic-session');
  assert.equal(calls[0].origin, 'https://preview.qabs1.store');
  assert.equal(calls[0].body, body);
  assert.equal(response.status, 200);

  const drafts = await storeDrafts({
    request: new Request('https://preview.qabs1.store/api/store-drafts', {
      headers: { cookie: '__Host-qdp_session=synthetic-session' }
    }),
    env
  });
  assert.equal(new URL(calls[1].url).pathname, '/studio/api/store-drafts');
  assert.equal(drafts.status, 200);
});

test('storefront proxy routes fail closed when the isolated binding is absent or unavailable', async () => {
  const request = new Request('https://preview.qabs1.store/studio/storefront-editor/qabs-fashion');
  const missing = await storefrontEditor({ request, env: {} });
  assert.equal(missing.status, 503);
  assert.deepEqual(await missing.json(), { error: 'studio_api_unavailable' });

  const unavailable = await rootAssets({
    request: new Request('https://preview.qabs1.store/storefront-assets/editor.js'),
    env: { STUDIO_API: { fetch: async () => { throw new Error('upstream'); } } }
  });
  assert.equal(unavailable.status, 503);
  assert.deepEqual(await unavailable.json(), { error: 'studio_api_unavailable' });
});
