import test from 'node:test';
import assert from 'node:assert/strict';
import worker, { sessionCookie } from '../infrastructure/cloudflare/worker-template/src/index.mjs';

function sessionDb({ sessionAvailable = true } = {}) {
  const state = { sessionReads: 0, revocations: [], user: {
    session_id: 'synthetic-session-id',
    csrf_token: 'synthetic-csrf-token',
    expires_at: new Date(Date.now() + 60_000).toISOString(),
    id: 'synthetic-customer',
    email: 'customer@example.test',
    display_name: 'Synthetic Customer',
    business_name: null,
    business_type: 'individual',
    status: 'active',
    role: 'customer'
  }};
  const DB = {
    prepare(sql) {
      let values = [];
      return {
        bind(...args) { values = args; return this; },
        async first() {
          if (sql.includes('SELECT s.id AS session_id')) {
            state.sessionReads += 1;
            if (!sessionAvailable) return null;
            assert.match(sql, /s\.revoked_at IS NULL/);
            assert.match(sql, /s\.expires_at>\?/);
            return state.user;
          }
          return null;
        },
        async run() {
          if (sql.includes('UPDATE sessions SET revoked_at=?')) state.revocations.push({ sql, values });
          return { success: true };
        }
      };
    }
  };
  return { DB, state };
}

function logoutRequest({ csrf = true } = {}) {
  const env = { APP_ORIGIN: 'https://preview.example.test', SESSION_COOKIE_NAME: 'qabs_preview_session' };
  const token = 'l'.repeat(43);
  const headers = {
    Origin: 'https://preview.example.test',
    Cookie: sessionCookie(token, env).split(';')[0]
  };
  if (csrf) headers['X-CSRF-Token'] = 'synthetic-csrf-token';
  return {
    env,
    request: new Request('https://preview.example.test/studio/api/auth/logout', {
      method: 'POST',
      headers
    })
  };
}

test('logout rejects missing CSRF and leaves the session active', async () => {
  const { DB, state } = sessionDb();
  const { env, request } = logoutRequest({ csrf: false });
  const response = await worker.fetch(request, { ...env, DB });
  assert.equal(response.status, 403);
  assert.deepEqual(await response.json(), { error: 'csrf_rejected' });
  assert.equal(state.sessionReads, 1);
  assert.equal(state.revocations.length, 0);
  assert.equal(response.headers.get('Set-Cookie'), null);
});

test('logout revokes the authenticated session and expires the browser cookie', async () => {
  const { DB, state } = sessionDb();
  const { env, request } = logoutRequest();
  const response = await worker.fetch(request, { ...env, DB });
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { ok: true });
  assert.equal(state.revocations.length, 1);
  assert.match(state.revocations[0].sql, /WHERE id=\? AND revoked_at IS NULL/);
  assert.equal(state.revocations[0].values[1], 'synthetic-session-id');
  const cookie = response.headers.get('Set-Cookie');
  assert.match(cookie, /Max-Age=0/);
  assert.match(cookie, /HttpOnly/);
  assert.match(cookie, /Secure/);
});

test('an expired or revoked session cannot retrieve the authenticated profile', async () => {
  const { DB, state } = sessionDb({ sessionAvailable: false });
  const env = { APP_ORIGIN: 'https://preview.example.test', SESSION_COOKIE_NAME: 'qabs_preview_session', DB };
  const token = 'e'.repeat(43);
  const response = await worker.fetch(new Request('https://preview.example.test/studio/api/me', {
    headers: { Cookie: sessionCookie(token, env).split(';')[0] }
  }), env);
  assert.equal(response.status, 401);
  assert.deepEqual(await response.json(), { error: 'authentication_required' });
  assert.equal(state.sessionReads, 1);
});
