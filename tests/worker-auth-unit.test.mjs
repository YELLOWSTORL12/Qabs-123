import test from 'node:test';
import assert from 'node:assert/strict';
import {
  validateRegistration,
  normalizeEmail,
  hashPassword,
  verifyPassword,
  sessionCookie,
  validateStoreReview
} from '../infrastructure/cloudflare/worker-template/src/index.mjs';
import worker from '../infrastructure/cloudflare/worker-template/src/index.mjs';
import studioWorker from '../infrastructure/cloudflare/workers/qabs-digital-portal-staging/worker.mjs';

test('normalizes and validates registration profile fields', () => {
  const result = validateRegistration({
    email: '  PERSON@Example.Test ',
    password: 'a-strong-test-password',
    displayName: '  Customer Name ',
    businessName: '  My Activity ',
    businessType: 'individual'
  });
  assert.equal(result.ok, true);
  assert.equal(result.email, 'person@example.test');
  assert.equal(result.displayName, 'Customer Name');
  assert.equal(result.businessName, 'My Activity');
  assert.equal(result.businessType, 'individual');
});

test('allows an omitted optional business name and rejects unsupported business types', () => {
  const valid = validateRegistration({
    email: 'person@example.test',
    password: 'a-strong-test-password',
    displayName: 'Customer'
  });
  assert.equal(valid.ok, true);
  assert.equal(valid.businessName, null);
  assert.deepEqual(
    validateRegistration({
      email: 'person@example.test',
      password: 'a-strong-test-password',
      displayName: 'Customer',
      businessType: 'limited_company'
    }),
    { ok: false, error: 'unsupported_business_type' }
  );
});

test('rejects weak passwords, malformed emails and oversized profile values', () => {
  for (const input of [
    { email: 'bad-email', password: 'a-strong-test-password', displayName: 'Customer' },
    { email: 'person@example.test', password: 'short', displayName: 'Customer' },
    { email: 'person@example.test', password: 'a-strong-test-password', displayName: 'x' },
    { email: 'person@example.test', password: 'a-strong-test-password', displayName: 'Customer', businessName: 'x'.repeat(121) }
  ]) {
    assert.equal(validateRegistration(input).ok, false);
  }
  assert.equal(normalizeEmail('not-an-email'), '');
});

test('password hashes are salted and verify only the correct password', async () => {
  const first = await hashPassword('a-strong-test-password');
  const second = await hashPassword('a-strong-test-password');
  assert.notEqual(first, second);
  assert.equal(await verifyPassword('a-strong-test-password', first), true);
  assert.equal(await verifyPassword('wrong-password', first), false);
  assert.equal(await verifyPassword('a-strong-test-password', 'plaintext'), false);
});

test('session cookie is Secure, HttpOnly and SameSite=Lax', () => {
  const cookie = sessionCookie('opaque-token', { SESSION_COOKIE_NAME: 'qabs_preview_session' });
  assert.match(cookie, /^qabs_preview_session=opaque-token;/);
  assert.match(cookie, /Secure/);
  assert.match(cookie, /HttpOnly/);
  assert.match(cookie, /SameSite=Lax/);
  assert.doesNotMatch(cookie, /Domain=/);
});

test('health endpoint is available without a database and is marked non-production', async () => {
  const response = await worker.fetch(new Request('https://preview.example.test/health'), {});
  assert.equal(response.status, 200);
  const body = await response.json();
  assert.equal(body.productionReady, false);
  assert.equal(body.environment, 'preview');
});

test('session endpoints fail closed when the D1 binding is missing', async () => {
  const env = { APP_ORIGIN: 'https://preview.example.test' };
  const me = await worker.fetch(new Request('https://preview.example.test/studio/api/me'), env);
  assert.equal(me.status, 503);
  assert.equal((await me.json()).error, 'auth_database_unavailable');

  const logout = await worker.fetch(new Request('https://preview.example.test/studio/api/auth/logout', {
    method: 'POST',
    headers: { Origin: 'https://preview.example.test' }
  }), env);
  assert.equal(logout.status, 503);
  assert.equal((await logout.json()).error, 'auth_database_unavailable');
});

test('logout rejects a cross-origin request before accessing session storage', async () => {
  const response = await worker.fetch(new Request('https://preview.example.test/studio/api/auth/logout', {
    method: 'POST',
    headers: { Origin: 'https://attacker.example.test' }
  }), { APP_ORIGIN: 'https://preview.example.test' });
  assert.equal(response.status, 403);
  assert.equal((await response.json()).error, 'origin_not_allowed');
});

test('registration and login reject cross-origin requests before touching D1', async () => {
  const env = { APP_ORIGIN: 'https://preview.example.test' };
  for (const route of ['/auth/register', '/auth/login']) {
    const response = await worker.fetch(new Request(`https://preview.example.test/studio/api${route}`, {
      method: 'POST',
      headers: {
        Origin: 'https://attacker.example.test',
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({ email: 'person@example.test', password: 'a-strong-test-password', displayName: 'Customer' })
    }), env);
    assert.equal(response.status, 403);
    assert.equal((await response.json()).error, 'origin_not_allowed');
  }
});

test('password recovery endpoints fail closed when the isolated D1 binding is unavailable', async () => {
  const env = { APP_ORIGIN: 'https://preview.example.test' };
  for (const route of ['/auth/password/forgot', '/auth/password/reset']) {
    const response = await worker.fetch(new Request(`https://preview.example.test/studio/api${route}`, {
      method: 'POST',
      headers: { Origin: 'https://preview.example.test', 'Content-Type': 'application/json' },
      body: JSON.stringify({})
    }), env);
    assert.equal(response.status, 503);
    assert.equal((await response.json()).error, 'auth_database_unavailable');
  }
});

test('public registration fails closed until the Resend provider is configured', async () => {
  const env = {
    APP_ORIGIN: 'https://preview.example.test',
    DB: {
      prepare() { throw new Error('registration_must_not_touch_database'); },
      batch() { throw new Error('registration_must_not_touch_database'); }
    }
  };
  const response = await worker.fetch(new Request('https://preview.example.test/studio/api/auth/register', {
    method: 'POST',
    headers: { Origin: 'https://preview.example.test', 'Content-Type': 'application/json' },
    body: JSON.stringify({
      email: 'new-customer@example.test',
      password: 'a-strong-test-password',
      displayName: 'New Customer',
      businessType: 'individual'
    })
  }), env);
  assert.equal(response.status, 503);
  assert.equal((await response.json()).error, 'email_delivery_not_configured');
});

test('store draft validation accepts a trimmed name and rejects invalid payloads', async () => {
  const { validateStoreDraft } = await import('../infrastructure/cloudflare/worker-template/src/index.mjs');
  assert.deepEqual(validateStoreDraft({ name: '  QABS Store  ' }), { ok: true, name: 'QABS Store' });
  assert.deepEqual(validateStoreDraft({ name: 'x' }), { ok: false, error: 'invalid_store_name' });
  assert.deepEqual(validateStoreDraft({ name: 'x'.repeat(101) }), { ok: false, error: 'invalid_store_name' });
  assert.deepEqual(validateStoreDraft([]), { ok: false, error: 'invalid_json' });
});

test('store draft endpoints fail closed without a D1 binding or authenticated session', async () => {
  const noDb = await worker.fetch(new Request('https://preview.example.test/studio/api/store-drafts'), {});
  assert.equal(noDb.status, 503);
  const db = { prepare() { return { bind() { return this; }, first: async () => null, all: async () => ({ results: [] }) }; } };
  const env = { APP_ORIGIN: 'https://preview.example.test', DB: db };
  const list = await worker.fetch(new Request('https://preview.example.test/studio/api/store-drafts'), env);
  assert.equal(list.status, 401);
});

test('store review actions enforce valid actions and mandatory review notes', () => {
  assert.deepEqual(validateStoreReview({ action: 'approve' }), { ok: true, action: 'approve', note: '' });
  assert.deepEqual(validateStoreReview({ action: 'mark_published' }), { ok: true, action: 'mark_published', note: '' });
  assert.deepEqual(validateStoreReview({ action: 'request_changes', note: 'Please add store details' }), { ok: true, action: 'request_changes', note: 'Please add store details' });
  assert.deepEqual(validateStoreReview({ action: 'request_changes', note: ' ' }), { ok: false, error: 'review_note_required' });
  assert.deepEqual(validateStoreReview({ action: 'reject', note: ' ' }), { ok: false, error: 'review_note_required' });
  assert.deepEqual(validateStoreReview({ action: 'go_live' }), { ok: false, error: 'invalid_review_action' });
  assert.deepEqual(validateStoreReview({ action: 'approve', note: 'x'.repeat(1001) }), { ok: false, error: 'invalid_review_note' });
});


test('store draft submission requires the authenticated session CSRF token', async () => {
  const token = 'a'.repeat(40);
  let lifecycleWriteAttempted = false;
  const sessionRow = {
    session_id: 'session-1',
    csrf_token: 'csrf-submit-test',
    expires_at: new Date(Date.now() + 60_000).toISOString(),
    id: 'user-1',
    email: 'customer@example.test',
    display_name: 'Customer',
    business_name: null,
    business_type: 'individual',
    role: 'customer'
  };
  const env = {
    APP_ORIGIN: 'https://preview.example.test',
    DB: {
      prepare(sql) {
        return {
          bind() { return this; },
          first: async () => {
            if (sql.includes('SELECT s.id AS session_id')) return sessionRow;
            if (sql.includes("UPDATE stores SET status='submitted'")) {
              lifecycleWriteAttempted = true;
              return { id: 'store-1', status: 'submitted' };
            }
            return null;
          },
          run: async () => ({ success: true })
        };
      }
    }
  };
  const cookie = sessionCookie(token, env).split(';')[0];
  const response = await worker.fetch(new Request('https://preview.example.test/studio/api/store-drafts/store-1/submit', {
    method: 'POST',
    headers: { Origin: 'https://preview.example.test', Cookie: cookie, 'Content-Type': 'application/json' },
    body: '{}'
  }), env);
  assert.equal(response.status, 403);
  assert.equal((await response.json()).error, 'csrf_rejected');
  assert.equal(lifecycleWriteAttempted, false);
});

test('store draft submission updates only the authenticated owner draft and records an audit event', async () => {
  const token = 'b'.repeat(40);
  const statements = [];
  const sessionRow = {
    session_id: 'session-2',
    csrf_token: 'csrf-submit-ok',
    expires_at: new Date(Date.now() + 60_000).toISOString(),
    id: 'owner-user-1',
    email: 'customer@example.test',
    display_name: 'Customer',
    business_name: null,
    business_type: 'individual',
    role: 'customer'
  };
  const env = {
    APP_ORIGIN: 'https://preview.example.test',
    DB: {
      prepare(sql) {
        return {
          values: [],
          bind(...values) { this.values = values; return this; },
          first: async () => {
            if (sql.includes('SELECT s.id AS session_id')) return sessionRow;
            if (sql.includes("UPDATE stores SET status='submitted'")) {
              statements.push({ sql, values: this.values });
              return { id: 'store-1', owner_user_id: 'owner-user-1', name: 'QABS Store', slug: 'qabs-store-a1b2c3', status: 'submitted' };
            }
            return null;
          },
          run: async () => { statements.push({ sql, values: this.values }); return { success: true }; }
        };
      }
    }
  };
  const cookie = sessionCookie(token, env).split(';')[0];
  const response = await worker.fetch(new Request('https://preview.example.test/studio/api/store-drafts/store-1/submit', {
    method: 'POST',
    headers: {
      Origin: 'https://preview.example.test',
      Cookie: cookie,
      'X-CSRF-Token': 'csrf-submit-ok',
      'Content-Type': 'application/json'
    },
    body: '{}'
  }), env);
  assert.equal(response.status, 200);
  const body = await response.json();
  assert.equal(body.store.id, 'store-1');
  assert.equal(body.store.status, 'submitted');
  const lifecycle = statements.find(item => item.sql.includes("UPDATE stores SET status='submitted'"));
  assert.ok(lifecycle);
  assert.ok(lifecycle.sql.includes('owner_user_id=?'));
  assert.ok(statements.some(item => item.sql.includes('store.draft.submit')));
});


async function makeStudioLoginEnv(emailVerified) {
  const password = 'correct-horse-battery-staple';
  const salt = 'ab'.repeat(16);
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveBits']);
  const digest = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: Uint8Array.from(salt.match(/../g), x => parseInt(x, 16)), iterations: 100000 }, key, 256);
  const passwordHash = Array.from(new Uint8Array(digest), x => x.toString(16).padStart(2, '0')).join('');
  const statements = [];
  const DB = {
    prepare(sql) {
      let values = [];
      return {
        bind(...args) { values = args; return this; },
        async first() {
          statements.push({ sql, values });
          if (sql.startsWith('INSERT INTO rate_limits')) return { count: 1 };
          if (sql === 'SELECT * FROM users WHERE email=?') {
            return { id: 'synthetic-client-1', email: 'person@example.test', role: 'client', email_verified: emailVerified, salt, password_hash: passwordHash };
          }
          if (sql.includes('SELECT enabled,version FROM account_mfa')) return null;
          return null;
        },
        async run() {
          statements.push({ sql, values });
          return { success: true, meta: { changes: 1 } };
        },
        async all() { return { results: [] }; }
      };
    }
  };
  return { password, statements, env: { APP_ORIGIN: 'https://preview.qabs1.store', APP_BASEPATH: '/studio', DB, REGISTRATION_ENABLED: 'false', EMAIL_LOGIN_ENABLED: 'false' } };
}

test('active Studio Worker denies password login for an unverified account without creating a session', async () => {
  const { password, statements, env } = await makeStudioLoginEnv(0);
  const response = await studioWorker.fetch(new Request('https://preview.qabs1.store/studio/api/auth/login', {
    method: 'POST',
    headers: { Origin: 'https://preview.qabs1.store', 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: 'person@example.test', password })
  }), env);
  assert.equal(response.status, 401);
  assert.deepEqual(await response.json(), { error: 'invalid_credentials' });
  assert.equal(statements.some(item => item.sql.startsWith('INSERT INTO sessions')), false);
});

test('active Studio Worker still permits verified customer password login', async () => {
  const { password, statements, env } = await makeStudioLoginEnv(1);
  const response = await studioWorker.fetch(new Request('https://preview.qabs1.store/studio/api/auth/login', {
    method: 'POST',
    headers: { Origin: 'https://preview.qabs1.store', 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: 'person@example.test', password })
  }), env);
  assert.equal(response.status, 200);
  assert.match(response.headers.get('Set-Cookie') || '', /__Host-qdp_session=/);
  assert.equal(statements.some(item => item.sql.startsWith('INSERT INTO sessions')), true);
});


async function makeStudioSessionEnv(emailVerified) {
  const token = 'b'.repeat(64);
  const statements = [];
  const DB = {
    prepare(sql) {
      let values = [];
      return {
        sql,
        bind(...args) { values = args; return this; },
        async first() {
          statements.push({ sql, values });
          if (sql.startsWith('INSERT INTO rate_limits')) return { count: 1 };
          if (sql.includes('SELECT s.hash,s.csrf,s.expires_at,u.id,u.email,u.role,u.email_verified')) {
            return {
              hash: 'c'.repeat(64),
              csrf: 'csrf-session-test',
              expires_at: Math.floor(Date.now() / 1000) + 60,
              id: 'synthetic-client-1',
              email: 'person@example.test',
              role: 'client',
              email_verified: emailVerified
            };
          }
          if (sql.includes('SELECT enabled,version FROM account_mfa')) return null;
          return null;
        },
        async run() { statements.push({ sql, values }); return { success: true, meta: { changes: 1 } }; },
        async all() { return { results: [] }; }
      };
    },
    async batch(items) {
      for (const item of items) statements.push({ sql: item.sql, values: item.values, batch: true });
      return items.map(() => ({ success: true, meta: { changes: 1 } }));
    }
  };
  return { token, statements, env: { APP_ORIGIN: 'https://preview.qabs1.store', APP_BASEPATH: '/studio', DB } };
}

test('active Studio Worker rejects existing sessions for unverified accounts', async () => {
  const { token, statements, env } = await makeStudioSessionEnv(0);
  const response = await studioWorker.fetch(new Request('https://preview.qabs1.store/studio/api/me', {
    headers: { Cookie: `__Host-qdp_session=${token}` }
  }), env);
  assert.equal(response.status, 401);
  assert.deepEqual(await response.json(), { error: 'authentication_required' });
  assert.equal(statements.some(item => item.sql.includes('SELECT enabled,version FROM account_mfa')), false);
});

test('active Studio Worker preserves authenticated sessions for verified customers', async () => {
  const { token, statements, env } = await makeStudioSessionEnv(1);
  const response = await studioWorker.fetch(new Request('https://preview.qabs1.store/studio/api/me', {
    headers: { Cookie: `__Host-qdp_session=${token}` }
  }), env);
  assert.equal(response.status, 200);
  const body = await response.json();
  assert.equal(body.id, 'synthetic-client-1');
  assert.equal(body.role, 'client');
  assert.equal(body.emailVerified, true);
  assert.equal(statements.some(item => item.sql.includes('SELECT enabled,version FROM account_mfa')), true);
});


test('active Studio Worker persists an authenticated LLC selection as a draft only', async () => {
  const { token, statements, env } = await makeStudioSessionEnv(1);
  const response = await studioWorker.fetch(new Request('https://preview.qabs1.store/studio/api/formation-selections', {
    method: 'POST',
    headers: {
      Cookie: `__Host-qdp_session=${token}`,
      Origin: 'https://preview.qabs1.store',
      'X-CSRF-Token': 'csrf-session-test',
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({
      attempt_id: '123e4567-e89b-12d3-a456-426614174000',
      entity: 'LLC',
      state: 'WY',
      company_name: 'QABS TEST COMPANY',
      activity: 'Software and e-commerce services',
      package: 'complete',
      addons: ['agent_renew']
    })
  }), env);
  assert.equal(response.status, 201);
  const body = await response.json();
  assert.equal(body.status, 'draft');
  assert.equal(body.paymentConfirmed, false);
  assert.equal(body.documentsCollected, false);
  assert.equal(body.selection.entity, 'LLC');
  assert.equal(body.selection.service_cents, 39800);
  assert.equal(body.selection.governmentFeesVerified, false);
  assert.equal(body.selection.totalPayable, null);
  assert.deepEqual(body.selection.addons, ['agent_renew']);
  assert.equal(statements.filter(item => item.batch).length, 2);
});

test('active Studio Worker rejects unsupported C-Corp formation selections', async () => {
  const { token, statements, env } = await makeStudioSessionEnv(1);
  const response = await studioWorker.fetch(new Request('https://preview.qabs1.store/studio/api/formation-selections', {
    method: 'POST',
    headers: {
      Cookie: `__Host-qdp_session=${token}`,
      Origin: 'https://preview.qabs1.store',
      'X-CSRF-Token': 'csrf-session-test',
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({
      attempt_id: '123e4567-e89b-12d3-a456-426614174001',
      entity: 'C-CORP',
      state: 'WY',
      company_name: 'QABS TEST COMPANY',
      activity: 'Software and e-commerce services',
      package: 'complete',
      addons: []
    })
  }), env);
  assert.equal(response.status, 400);
  assert.deepEqual(await response.json(), { error: 'invalid_selection' });
  assert.equal(statements.some(item => item.batch), false);
});
