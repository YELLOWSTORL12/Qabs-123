import test from 'node:test';
import assert from 'node:assert/strict';
import worker from '../infrastructure/cloudflare/workers/qabs-isolated-staging-worker-staging/entrypoint.mjs';
import { EXPECTED_D1_UUID, EXPECTED_D1_NAME, EXPECTED_R2_BUCKET } from '../infrastructure/cloudflare/workers/qabs-isolated-staging-worker-staging/manifest-guard.mjs';

test('staging login page permits same-origin API calls and binds explicit form fields', async () => {
  const env = {
    DB: {},
    DOCUMENTS_R2: {},
    QABS_STAGING_ENV: 'staging',
    QABS_STAGING_D1_UUID: EXPECTED_D1_UUID,
    QABS_STAGING_D1_NAME: EXPECTED_D1_NAME,
    QABS_STAGING_DOCUMENTS_R2_BUCKET: EXPECTED_R2_BUCKET,
    RECOVERED_FORMATION: { fetch: async () => new Response('synthetic') },
    RECOVERED_DASHBOARD: { fetch: async () => new Response('synthetic') },
    RECOVERED_COMMERCE: { fetch: async () => new Response('synthetic') }
  };
  const response = await worker.fetch(new Request('https://isolated.example.test/login'), env);
  assert.equal(response.status, 200);
  const csp = response.headers.get('content-security-policy') || '';
  assert.match(csp, /connect-src 'self'/);
  const html = await response.text();
  assert.match(html, /emailInput=document\.querySelector\('#email'\)/);
  assert.match(html, /passwordInput=document\.querySelector\('#password'\)/);
  assert.match(html, /email:emailInput\.value,password:passwordInput\.value/);
  assert.match(html, /emailInput\.value,password=passwordInput\.value/);
  assert.doesNotMatch(html, /form\.email\.value|form\.password\.value/);
});
