import test from 'node:test';
import assert from 'node:assert/strict';
import worker, { hashPassword } from '../infrastructure/cloudflare/worker-template/src/index.mjs';

function memoryDb(user) {
  const state = { user, session: null, audits: [], rateAttempts: 0 };
  return {
    state,
    prepare(sql) {
      let values = [];
      return {
        bind(...args) { values = args; return this; },
        async first() {
          if (sql.includes('INSERT INTO auth_rate_limits')) {
            state.rateAttempts += 1;
            return { attempts: state.rateAttempts };
          }
          if (sql.includes('SELECT id,password_hash,status FROM users')) return state.user;
          if (sql.includes('SELECT s.id AS session_id')) {
            if (!state.session || values[0] !== state.session.tokenHash) return null;
            return {
              session_id: state.session.id,
              csrf_token: state.session.csrf,
              expires_at: state.session.expiresAt,
              id: state.user.id,
              email: state.user.email,
              display_name: state.user.display_name,
              business_name: state.user.business_name,
              business_type: state.user.business_type,
              status: 'active',
              role: 'customer'
            };
          }
          return null;
        },
        async run() {
          if (sql.includes('INSERT INTO sessions')) {
            state.session = {
              id: values[0], userId: values[1], tokenHash: values[2],
              csrf: values[3], expiresAt: values[4]
            };
          }
          if (sql.includes('INSERT INTO audit_events')) state.audits.push({ sql, values });
          return { success: true };
        }
      };
    }
  };
}

test('preview login creates an HttpOnly session and /me returns its CSRF token', async () => {
  const passwordHash = await hashPassword('strong-test-password-123');
  const DB = memoryDb({
    id: 'synthetic-customer-1',
    email: 'customer@example.test',
    password_hash: passwordHash,
    status: 'active',
    display_name: 'Synthetic Customer',
    business_name: null,
    business_type: 'individual'
  });
  const env = { APP_ORIGIN: 'https://preview.example.test', DB, SESSION_COOKIE_NAME: 'qabs_preview_session' };

  const login = await worker.fetch(new Request('https://preview.example.test/studio/api/auth/login', {
    method: 'POST',
    headers: { Origin: 'https://preview.example.test', 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: ' CUSTOMER@example.test ', password: 'strong-test-password-123' })
  }), env);

  assert.equal(login.status, 200);
  assert.deepEqual(await login.json(), { ok: true });
  const setCookie = login.headers.get('Set-Cookie');
  assert.match(setCookie, /^qabs_preview_session=[A-Za-z0-9_-]{40,64};/);
  assert.match(setCookie, /HttpOnly/);
  assert.match(setCookie, /Secure/);
  assert.match(setCookie, /SameSite=Lax/);
  assert.equal(DB.state.audits.length, 1);

  const cookie = setCookie.split(';', 1)[0];
  const me = await worker.fetch(new Request('https://preview.example.test/studio/api/me', {
    headers: { Cookie: cookie }
  }), env);
  assert.equal(me.status, 200);
  const profile = await me.json();
  assert.equal(profile.id, 'synthetic-customer-1');
  assert.equal(profile.role, 'customer');
  assert.equal(typeof profile.csrfToken, 'string');
  assert.ok(profile.csrfToken.length >= 32);
});

test('preview login rejects invalid credentials without issuing a session', async () => {
  const passwordHash = await hashPassword('strong-test-password-123');
  const DB = memoryDb({
    id: 'synthetic-customer-2',
    email: 'customer@example.test',
    password_hash: passwordHash,
    status: 'active'
  });
  const env = { APP_ORIGIN: 'https://preview.example.test', DB };
  const response = await worker.fetch(new Request('https://preview.example.test/studio/api/auth/login', {
    method: 'POST',
    headers: { Origin: 'https://preview.example.test', 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: 'customer@example.test', password: 'incorrect-password' })
  }), env);
  assert.equal(response.status, 401);
  assert.deepEqual(await response.json(), { error: 'invalid_credentials' });
  assert.equal(DB.state.session, null);
  assert.equal(DB.state.audits.length, 0);
});


test('login rate limit blocks the eleventh attempt in the configured window', async () => {
  const passwordHash = await hashPassword('strong-test-password-123');
  const DB = memoryDb({
    id: 'synthetic-customer-rate-limit',
    email: 'customer@example.test',
    password_hash: passwordHash,
    status: 'active',
    display_name: 'Synthetic Customer',
    business_name: null,
    business_type: 'individual'
  });
  const env = { APP_ORIGIN: 'https://preview.example.test', DB };
  let lastResponse;
  for (let attempt = 0; attempt < 11; attempt += 1) {
    lastResponse = await worker.fetch(new Request('https://preview.example.test/studio/api/auth/login', {
      method: 'POST',
      headers: { Origin: 'https://preview.example.test', 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'customer@example.test', password: 'incorrect-password' })
    }), env);
  }
  assert.equal(lastResponse.status, 429);
  assert.deepEqual(await lastResponse.json(), { error: 'too_many_attempts' });
  assert.equal(DB.state.rateAttempts, 11);
  assert.equal(DB.state.session, null);
  assert.equal(DB.state.audits.length, 0);
});

test('login persists only a hash of the opaque session token', async () => {
  const passwordHash = await hashPassword('strong-test-password-123');
  const DB = memoryDb({
    id: 'synthetic-customer-token-hash',
    email: 'customer@example.test',
    password_hash: passwordHash,
    status: 'active',
    display_name: 'Synthetic Customer',
    business_name: null,
    business_type: 'individual'
  });
  const env = { APP_ORIGIN: 'https://preview.example.test', DB };
  const response = await worker.fetch(new Request('https://preview.example.test/studio/api/auth/login', {
    method: 'POST',
    headers: { Origin: 'https://preview.example.test', 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: 'customer@example.test', password: 'strong-test-password-123' })
  }), env);
  assert.equal(response.status, 200);
  const token = response.headers.get('Set-Cookie').split(';', 1)[0].split('=')[1];
  assert.ok(DB.state.session.tokenHash);
  assert.notEqual(DB.state.session.tokenHash, token);
  assert.equal(DB.state.session.tokenHash.length, 43);
});
