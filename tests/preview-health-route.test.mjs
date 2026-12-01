import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { onRequest } from '../functions/health.js';

test('Pages Functions route manifests include health and Studio API endpoints', async () => {
  for (const relativePath of ['../_routes.json', '../public/_routes.json']) {
    const manifest = JSON.parse(await readFile(new URL(relativePath, import.meta.url), 'utf8'));
    assert.ok(manifest.include.includes('/health'), `${relativePath} must route /health through Pages Functions`);
    assert.ok(manifest.include.includes('/studio/api/*'), `${relativePath} must route Studio API requests through Pages Functions`);
  }
});

test('preview health probes the Worker root health endpoint', async () => {
  let requestedUrl = '';
  const response = await onRequest({
    request: new Request('https://preview.example/health'),
    env: {
      STUDIO_API: {
        fetch: async request => {
          requestedUrl = new URL(request.url).pathname;
          return Response.json({
            service: 'QABS Preview Auth API',
            environment: 'preview',
            productionReady: false,
            emailConfigured: true,
            emailDeliveryVerified: false,
            registrationEnabled: true,
            passwordRecoveryEnabled: true
          });
        }
      }
    }
  });
  assert.equal(requestedUrl, '/health');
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
