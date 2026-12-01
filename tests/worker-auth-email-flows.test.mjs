import test from 'node:test';
import assert from 'node:assert/strict';
import worker from '../infrastructure/cloudflare/worker-template/src/index.mjs';

function noWriteDb() {
  const state = { writes: 0, reads: 0 };
  return {
    state,
    prepare() {
      state.reads += 1;
      return {
        bind() { return this; },
        async first() { return null; },
        async run() { state.writes += 1; return { success: true }; }
      };
    },
    async batch() { state.writes += 1; return []; }
  };
}
function post(path, body, origin = 'https://preview.example.test') {
  return new Request(`https://preview.example.test/studio/api${path}`, {
    method: 'POST',
    headers: { Origin: origin, 'Content-Type': 'application/json' },
    body: JSON.stringify(body)
  });
}

test('registration fails closed before touching D1 when Resend is not configured', async () => {
  const DB = noWriteDb();
  const response = await worker.fetch(post('/auth/register', {
    email: 'new@example.test',
    displayName: 'New Customer',
    password: 'strong-password-123'
  }), { APP_ORIGIN: 'https://preview.example.test', DB });
  assert.equal(response.status, 503);
  assert.deepEqual(await response.json(), { error: 'email_delivery_not_configured' });
  assert.equal(DB.state.reads, 0);
  assert.equal(DB.state.writes, 0);
});

test('password recovery fails closed before touching D1 when Resend is not configured', async () => {
  const DB = noWriteDb();
  const response = await worker.fetch(post('/auth/password/forgot', {
    email: 'customer@example.test'
  }), { APP_ORIGIN: 'https://preview.example.test', DB });
  assert.equal(response.status, 503);
  assert.deepEqual(await response.json(), { error: 'email_delivery_not_configured' });
  assert.equal(DB.state.reads, 0);
  assert.equal(DB.state.writes, 0);
});

test('email verification rate-limits malformed-token attempts before token lookup', async () => {
  const DB = noWriteDb();
  const response = await worker.fetch(post('/auth/verify-email', { token: 'not-a-token' }), {
    APP_ORIGIN: 'https://preview.example.test', DB
  });
  assert.equal(response.status, 400);
  assert.deepEqual(await response.json(), { error: 'invalid_or_expired_token' });
  assert.equal(DB.state.reads, 1); // The IP rate-limit counter is checked before token lookup.
  assert.equal(DB.state.writes, 0);
});

test('password reset rejects malformed tokens and weak passwords without querying D1', async () => {
  const DB = noWriteDb();
  const response = await worker.fetch(post('/auth/password/reset', {
    token: 'not-a-token',
    password: 'short'
  }), { APP_ORIGIN: 'https://preview.example.test', DB });
  assert.equal(response.status, 400);
  assert.deepEqual(await response.json(), { error: 'invalid_or_expired_token_or_password' });
  assert.equal(DB.state.reads, 0);
  assert.equal(DB.state.writes, 0);
});

test('email actions reject untrusted origins before accessing D1', async () => {
  const DB = noWriteDb();
  const response = await worker.fetch(post('/auth/verify-email', {
    token: 'a'.repeat(64)
  }, 'https://attacker.example'), { APP_ORIGIN: 'https://preview.example.test', DB });
  assert.equal(response.status, 403);
  assert.deepEqual(await response.json(), { error: 'origin_not_allowed' });
  assert.equal(DB.state.reads, 0);
  assert.equal(DB.state.writes, 0);
});


test('preview health reports configured email capability without claiming delivery was verified', async () => {
  const response = await worker.fetch(new Request('https://preview.example.test/health'), {
    APP_ENV: 'preview',
    APP_ORIGIN: 'https://preview.example.test',
    MAIL_FROM: 'noreply@example.test',
    RESEND_API_KEY: 're_test_placeholder'
  });
  assert.equal(response.status, 200);
  const body = await response.json();
  assert.equal(body.emailConfigured, true);
  assert.equal(body.emailDeliveryVerified, false);
  assert.equal(body.registrationEnabled, true);
  assert.equal(body.passwordRecoveryEnabled, true);
  assert.equal(body.productionReady, false);
});

test('preview health keeps registration and recovery disabled when email configuration is incomplete', async () => {
  const response = await worker.fetch(new Request('https://preview.example.test/health'), {
    APP_ENV: 'preview',
    APP_ORIGIN: 'https://preview.example.test',
    MAIL_FROM: '',
    RESEND_API_KEY: 're_test_placeholder'
  });
  assert.equal(response.status, 200);
  const body = await response.json();
  assert.equal(body.emailConfigured, false);
  assert.equal(body.emailDeliveryVerified, false);
  assert.equal(body.registrationEnabled, false);
  assert.equal(body.passwordRecoveryEnabled, false);
});

test('valid email verification stays pending and does not consume its token when password-setup email is unavailable', async () => {
  const DB = noWriteDb();
  const response = await worker.fetch(post('/auth/verify-email', { token: 'a'.repeat(64) }), {
    APP_ORIGIN: 'https://preview.example.test',
    DB
  });
  assert.equal(response.status, 503);
  assert.deepEqual(await response.json(), { error: 'email_delivery_not_configured' });
  assert.equal(DB.state.writes, 0);
});
