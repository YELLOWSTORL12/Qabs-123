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

test('preview registration contract creates a customer session only in configured preview', async () => {
  const handler = createEmailVerificationHandler({ json, readJson });
  const calls = [];
  const DB = {
    prepare(sql) { return { bind(...args) { return { sql, args, first: async () => null, run: async () => { calls.push({ sql, args }); } }; } }; },
    batch: async statements => { calls.push(...statements); }
  };
  const body = { email: 'synthetic@example.invalid', displayName: 'Synthetic Preview', password: 'long-password-12345', role: 'admin' };
  const request = () => new Request('https://preview.example.test/auth/register', {
    method: 'POST', headers: { Origin: 'https://preview.example.test', 'Content-Type': 'application/json' }, body: JSON.stringify(body)
  });
  const env = { APP_ORIGIN: 'https://preview.example.test', APP_ENV: 'preview', PREVIEW_EMAIL_VERIFICATION_BYPASS: 'true', DB };
  const response = await handler(request(), env, '/auth/register');
  assert.equal(response.status, 201);
  assert.deepEqual(await response.json(), { ok: true, emailVerificationBypassed: true });
  assert.match(response.headers.get('Set-Cookie'), /^qabs_preview_session=.*; Secure; HttpOnly; SameSite=Lax$/);
  const user = calls.find(call => call.sql.includes('INSERT INTO users'));
  assert.equal(user.args[8], 'active');
  assert.ok(user.args[9], 'preview verification timestamp is recorded');
  const role = calls.find(call => call.sql.includes('INSERT INTO user_roles'));
  assert.match(role.sql, /'role_customer'/);
  assert.equal(calls.some(call => call.sql.includes('INSERT INTO sessions')), true);

  for (const config of [
    { APP_ENV: 'production', PREVIEW_EMAIL_VERIFICATION_BYPASS: 'true' },
    { APP_ENV: 'preview', PREVIEW_EMAIL_VERIFICATION_BYPASS: 'false' },
  ]) {
    const result = await handler(request(), { ...env, ...config }, '/auth/register');
    assert.equal(result.status, 503);
    assert.deepEqual(await result.json(), { error: 'email_verification_not_configured' });
    assert.equal(result.headers.get('Set-Cookie'), null);
  }
});
