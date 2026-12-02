import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { onRequest } from '../functions/health.js';

test('Pages Functions route manifests include API, storefront and Studio endpoints', async () => {
  for (const relativePath of ['../_routes.json', '../public/_routes.json']) {
    const manifest = JSON.parse(await readFile(new URL(relativePath, import.meta.url), 'utf8'));
    assert.ok(manifest.include.includes('/health'), `${relativePath} must route /health through Pages Functions`);
    assert.ok(manifest.include.includes('/api/*'), `${relativePath} must route API endpoints through Pages Functions`);
    assert.ok(manifest.include.includes('/storefront-assets/*'), `${relativePath} must route storefront asset proxy requests through Pages Functions`);
    assert.ok(manifest.include.includes('/storefront/*'), `${relativePath} must route storefront requests through Pages Functions`);
    assert.ok(manifest.include.includes('/templates/*'), `${relativePath} must route template requests through Pages Functions`);
    assert.ok(manifest.include.includes('/studio/*'), `${relativePath} must route Studio requests through Pages Functions`);
    assert.ok(manifest.include.includes('/workspace/*'), `${relativePath} must route workspace requests through Pages Functions`);
    assert.ok(manifest.include.includes('/login'), `${relativePath} must route the dedicated login page through Pages Functions`);
  }
});

test('preview health probes the deployed Studio Worker health and config endpoints', async () => {
  const requestedPaths = [];
  const response = await onRequest({
    request: new Request('https://preview.example/health'),
    env: {
      STUDIO_API: {
        fetch: async request => {
          const path = new URL(request.url).pathname;
          requestedPaths.push(path);
          if (path === '/studio/health') {
            return Response.json({
              service: 'Qabs Digital Portal',
              environment: 'isolated-preview',
              productionReady: false,
              payments: false,
              emailVerification: true,
              passwordRecovery: true
            });
          }
          return Response.json({
            stage: 'isolated-preview',
            payments: false,
            registration: true,
            emailVerification: true,
            passwordRecovery: true
          });
        }
      }
    }
  });
  assert.deepEqual(requestedPaths.sort(), ['/studio/api/config', '/studio/health']);
  assert.equal(response.status, 200);
  const body = await response.json();
  assert.equal(body.api, 'ok');
  assert.equal(body.productionReady, false);
  assert.equal(body.payments, false);
  assert.equal(body.email, 'configured_unverified');
  assert.equal(body.emailDeliveryVerified, false);
  assert.equal(body.registrationEnabled, true);
  assert.equal(body.passwordRecoveryEnabled, true);
});

test('preview health fails closed when the Worker is unavailable or not the isolated preview API', async () => {
  const response = await onRequest({
    request: new Request('https://preview.example/health'),
    env: { STUDIO_API: { fetch: async () => Response.json({ error: 'not_found' }, { status: 404 }) } }
  });
  assert.equal(response.status, 503);
  assert.equal((await response.json()).status, 'degraded');
});

import { onRequest as onStoreDraftsRequest } from '../functions/api/store-drafts/[[path]].js';
import { onRequest as onStoreContentRequest } from '../functions/api/store-content/[[path]].js';

test('store API aliases forward to the canonical Studio API namespace', async () => {
  for (const [handler, path] of [
    [onStoreDraftsRequest, '/api/store-drafts'],
    [onStoreContentRequest, '/api/store-content/products']
  ]) {
    let forwardedPath = '';
    const response = await handler({
      request: new Request('https://preview.example' + path),
      env: {
        STUDIO_API: {
          fetch: async request => {
            forwardedPath = new URL(request.url).pathname;
            return Response.json({ ok: true });
          }
        }
      }
    });
    assert.equal(response.status, 200);
    assert.equal(forwardedPath, path.replace(/^\/api/, '/studio/api'));
  }
});
