import test from 'node:test';
import assert from 'node:assert/strict';
import worker from '../infrastructure/cloudflare/workers/qabs-isolated-staging-worker-staging/entrypoint.mjs';
import {
  EXPECTED_D1_NAME, EXPECTED_D1_UUID, EXPECTED_R2_BUCKET
} from '../infrastructure/cloudflare/workers/qabs-isolated-staging-worker-staging/manifest-guard.mjs';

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

test('worker blocks same-origin mutation without a CSRF cookie/header pair before database access', async () => {
  const response = await worker.fetch(new Request('https://staging.example.invalid/api/platform/requests', {
    method: 'POST',
    headers: { origin: 'https://staging.example.invalid', 'content-type': 'application/json' },
    body: JSON.stringify({ kind: 'company_formation', attempt_id: 'attempt-12345678', payload: {} })
  }), env);
  assert.equal(response.status, 403);
  assert.deepEqual(await response.json(), { error: 'CSRF_INVALID' });
});

test('worker blocks cross-origin mutations even when a syntactically valid CSRF token is supplied', async () => {
  const token = '123e4567-e89b-42d3-a456-426614174000';
  const response = await worker.fetch(new Request('https://staging.example.invalid/api/platform/requests', {
    method: 'POST',
    headers: {
      origin: 'https://attacker.example',
      cookie: `__Host-qabs_csrf=${token}`,
      'x-csrf-token': token,
      'content-type': 'application/json'
    },
    body: JSON.stringify({ kind: 'company_formation', attempt_id: 'attempt-12345678', payload: {} })
  }), env);
  assert.equal(response.status, 403);
  assert.deepEqual(await response.json(), { error: 'ORIGIN_NOT_ALLOWED' });
});

test('CSRF endpoint issues a host-only secure CSRF cookie', async () => {
  const response = await worker.fetch(new Request('https://staging.example.invalid/api/auth/csrf'), env);
  assert.equal(response.status, 200);
  const cookie = response.headers.get('set-cookie') || '';
  assert.match(cookie, /^__Host-qabs_csrf=/);
  assert.match(cookie, /; Secure/);
  assert.match(cookie, /; HttpOnly/);
  assert.match(cookie, /; SameSite=Strict/);
  assert.match(cookie, /; Path=\//);
});

test('safe health reads remain available without a CSRF token', async () => {
  const response = await worker.fetch(new Request('https://staging.example.invalid/health'), env);
  assert.equal(response.status, 200);
  assert.equal((await response.json()).environment, 'staging');
});
