import test from 'node:test';
import assert from 'node:assert/strict';
import { onRequest } from '../functions/health.js';

const workerPayload = {
  service: 'Qabs Digital Portal',
  environment: 'isolated-preview',
  productionReady: false,
  payments: false,
  emailVerification: false,
  passwordRecovery: false
};
const configPayload = {
  stage: 'isolated-preview',
  payments: false,
  registration: false,
  emailVerification: false,
  passwordRecovery: false
};

test('Pages health reports the deployed isolated Studio Worker as healthy', async () => {
  const seen = [];
  const response = await onRequest({
    request: new Request('https://preview.qabs1.store/health'),
    env: {
      STUDIO_API: {
        async fetch(request) {
          const path = new URL(request.url).pathname;
          seen.push(path);
          return Response.json(path === '/studio/health' ? workerPayload : configPayload);
        }
      }
    }
  });
  assert.equal(response.status, 200);
  assert.deepEqual(seen.sort(), ['/studio/api/config', '/studio/health']);
  assert.deepEqual(await response.json(), {
    status: 'ok',
    environment: 'preview',
    api: 'ok',
    productionReady: false,
    payments: false,
    email: 'not_configured',
    emailDeliveryVerified: false,
    registrationEnabled: false,
    passwordRecoveryEnabled: false
  });
});

test('Pages health remains degraded for an unexpected or production Worker', async () => {
  const response = await onRequest({
    request: new Request('https://preview.qabs1.store/health'),
    env: {
      STUDIO_API: {
        async fetch() {
          return Response.json({ ...workerPayload, environment: 'production-limited' });
        }
      }
    }
  });
  assert.equal(response.status, 503);
  assert.equal((await response.json()).api, 'unavailable');
});

test('Pages health fails closed when the service binding is missing', async () => {
  const response = await onRequest({
    request: new Request('https://preview.qabs1.store/health'),
    env: {}
  });
  assert.equal(response.status, 503);
  assert.equal((await response.json()).api, 'unavailable');
});
