import test from 'node:test';
import assert from 'node:assert/strict';
import { onRequest } from '../functions/health.js';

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
            productionReady: false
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
  assert.equal(body.registrationEnabled, false);
  assert.equal(body.passwordRecoveryEnabled, false);
});

test('preview health fails closed when the Worker is unavailable or not the isolated preview API', async () => {
  const response = await onRequest({
    request: new Request('https://preview.example/health'),
    env: { STUDIO_API: { fetch: async () => Response.json({ error: 'not_found' }, { status: 404 }) } }
  });
  assert.equal(response.status, 503);
  assert.equal((await response.json()).status, 'degraded');
});
