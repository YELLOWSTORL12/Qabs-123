import test from 'node:test';
import assert from 'node:assert/strict';
import { createPasswordRecoveryHandler } from '../infrastructure/cloudflare/worker-template/src/passwordRecovery.mjs';

const json = (body, status = 200, headers = {}) => new Response(JSON.stringify(body), { status, headers });
const readJson = async request => request.json();

test('password recovery handler ignores unrelated paths', async () => {
  const handler = createPasswordRecoveryHandler({ json, readJson });
  const response = await handler(new Request('https://preview.example.test/other'), {}, '/other');
  assert.equal(response, null);
});

test('password recovery is unavailable without a configured provider outside preview', async () => {
  const handler = createPasswordRecoveryHandler({ json, readJson });
  const request = new Request('https://preview.example.test/auth/password/forgot', {
    method: 'POST',
    headers: { Origin: 'https://preview.example.test', 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: 'test@example.com' })
  });
  const response = await handler(new Request(request), { APP_ORIGIN: 'https://preview.example.test' }, '/auth/password/forgot');
  assert.equal(response.status, 503);
  assert.deepEqual(await response.json(), { error: 'password_recovery_not_configured' });
});
