import test from 'node:test';
import assert from 'node:assert/strict';
import { onRequest as proxyStudioApi } from '../functions/studio/api/[[path]].js';
import { onRequest as previewHealth } from '../functions/health.js';

test('Studio API Pages Function forwards the original same-origin request to the isolated service binding', async () => {
  let received;
  const request = new Request('https://preview.qabs1.store/studio/api/requests', {
    method: 'GET',
    headers: { accept: 'application/json', cookie: '__Host-qdp_session=test-session' }
  });
  const response = await proxyStudioApi({
    request,
    env: { STUDIO_API: { fetch: async incoming => {
      received = incoming;
      return Response.json({ requests: [] }, { status: 200 });
    } } }
  });
  assert.equal(received.url, request.url);
  assert.equal(received.method, 'GET');
  assert.equal(received.headers.get('cookie'), '__Host-qdp_session=test-session');
  assert.equal(response.status, 200);
  assert.equal(response.headers.get('cache-control'), 'no-store');
  assert.deepEqual(await response.json(), { requests: [] });
});

test('Studio API Pages Function fails closed when the isolated binding is missing or unavailable', async () => {
  const request = new Request('https://preview.qabs1.store/studio/api/me');
  const missing = await proxyStudioApi({ request, env: {} });
  assert.equal(missing.status, 503);
  assert.deepEqual(await missing.json(), { error: 'studio_api_unavailable' });

  const unavailable = await proxyStudioApi({ request, env: { STUDIO_API: { fetch: async () => { throw new Error('upstream'); } } } });
  assert.equal(unavailable.status, 503);
  assert.deepEqual(await unavailable.json(), { error: 'studio_api_unavailable' });
});

test('Preview health check verifies the isolated API config endpoint without sending credentials', async () => {
  let probe;
  const response = await previewHealth({
    request: new Request('https://preview.qabs1.store/health'),
    env: { STUDIO_API: { fetch: async incoming => {
      probe = incoming;
      return Response.json({ registration: false, emailVerification: false, passwordRecovery: false, emailCodeLogin: false, stage: 'isolated-preview', payments: false });
    } } }
  });
  assert.equal(probe.url, 'https://preview.qabs1.store/studio/api/config');
  assert.equal(probe.method, 'GET');
  assert.equal(probe.headers.has('cookie'), false);
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { status: 'ok', environment: 'preview', api: 'ok', payments: false, emailDisabled: true });
});

test('Preview health check fails closed for production, payment-enabled, or email-enabled API configuration', async () => {
  for (const config of [
    { stage: 'production-limited', payments: false },
    { stage: 'isolated-preview', payments: true, emailVerification: false, passwordRecovery: false, emailCodeLogin: false },
    { stage: 'isolated-preview', payments: false, emailVerification: true, passwordRecovery: false, emailCodeLogin: false },
    { stage: 'isolated-preview', payments: false, emailVerification: false, passwordRecovery: true, emailCodeLogin: false },
    { stage: 'isolated-preview', payments: false, emailVerification: false, passwordRecovery: false, emailCodeLogin: true },
    { stage: 'isolated-preview' }
  ]) {
    const response = await previewHealth({
      request: new Request('https://preview.qabs1.store/health'),
      env: { STUDIO_API: { fetch: async () => Response.json(config) } }
    });
    assert.equal(response.status, 503);
    const payload = await response.json();
    const emailDisabled = config.emailVerification === false
      && config.passwordRecovery === false
      && config.emailCodeLogin === false;
    assert.deepEqual(payload, { status: 'degraded', environment: 'preview', api: 'unavailable', payments: false, emailDisabled });
  }
});

test('Preview health check returns 503 when the isolated API is unhealthy', async () => {
  const response = await previewHealth({
    request: new Request('https://preview.qabs1.store/health'),
    env: { STUDIO_API: { fetch: async () => new Response('unavailable', { status: 503, headers: { 'content-type': 'text/plain' } }) } }
  });
  assert.equal(response.status, 503);
  assert.deepEqual(await response.json(), { status: 'degraded', environment: 'preview', api: 'unavailable', payments: false, emailDisabled: false });
});
