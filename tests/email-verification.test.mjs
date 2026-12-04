import test from 'node:test';
import assert from 'node:assert/strict';
import { createEmailVerificationHandler } from '../infrastructure/cloudflare/worker-template/src/emailVerification.mjs';

const json = (body, status = 200, headers = {}) => new Response(JSON.stringify(body), { status, headers });
const readJson = async request => request.json();

test('email verification handler ignores unrelated paths', async () => {
  const handler = createEmailVerificationHandler({ json, readJson });
  assert.equal(await handler(new Request('https://preview.example.test/other'), {}, '/other'), null);
});

test('registration fails closed when email delivery is not configured', async () => {
  const handler = createEmailVerificationHandler({ json, readJson });
  const request = new Request('https://app.example.test/auth/register', {
    method: 'POST',
    headers: { Origin: 'https://app.example.test', 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: 'user@example.com', displayName: 'User', password: 'a-strong-password-123' })
  });
  const response = await handler(request, { APP_ORIGIN: 'https://app.example.test', DB: {} }, '/auth/register');
  assert.equal(response.status, 503);
  assert.deepEqual(await response.json(), { error: 'email_verification_not_configured' });
});
