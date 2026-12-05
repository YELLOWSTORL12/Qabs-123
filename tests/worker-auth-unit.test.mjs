import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import {
  validateRegistration,
  normalizeEmail,
  hashPassword,
  verifyPassword,
  sessionCookie,
  validateStoreReview
} from '../infrastructure/cloudflare/worker-template/src/index.mjs';
import worker from '../infrastructure/cloudflare/worker-template/src/index.mjs';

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

test('legacy D1 PBKDF2 hex password hashes verify with stored salt and iterations', async () => {
  const password = 'legacy-preview-password';
  const salt = '11223344556677889900aabbccddeeff';
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: Uint8Array.from(salt.match(/../g), part => parseInt(part, 16)), iterations: 100000 }, key, 256);
  const digest = Array.from(new Uint8Array(bits), byte => byte.toString(16).padStart(2, '0')).join('');
  const legacyUser = { password_hash: digest, salt, iterations: 100000 };
  assert.equal(await verifyPassword(password, legacyUser), true);
  assert.equal(await verifyPassword('wrong-password', legacyUser), false);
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

test('password recovery endpoints remain explicitly unavailable until a secure mail flow exists', async () => {
  const env = { APP_ORIGIN: 'https://preview.example.test' };
  for (const route of ['/auth/password/forgot', '/auth/password/reset']) {
    const response = await worker.fetch(new Request(`https://preview.example.test/studio/api${route}`, {
      method: 'POST',
      headers: { Origin: 'https://preview.example.test', 'Content-Type': 'application/json' },
      body: JSON.stringify({})
    }), env);
    assert.equal(response.status, 503);
    assert.equal((await response.json()).error, 'password_recovery_not_configured');
  }
});

test('public registration fails closed until email verification is implemented', async () => {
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
  assert.equal((await response.json()).error, 'email_verification_not_configured');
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
  assert.deepEqual(validateStoreReview({ action: 'request_changes', note: 'Please add store details' }), { ok: true, action: 'request_changes', note: 'Please add store details' });
  assert.deepEqual(validateStoreReview({ action: 'request_changes', note: ' ' }), { ok: false, error: 'review_note_required' });
  assert.deepEqual(validateStoreReview({ action: 'reject', note: ' ' }), { ok: false, error: 'review_note_required' });
  assert.deepEqual(validateStoreReview({ action: 'publish' }), { ok: false, error: 'invalid_review_action' });
  assert.deepEqual(validateStoreReview({ action: 'approve', note: 'x'.repeat(1001) }), { ok: false, error: 'invalid_review_note' });
});


test('preview registration persists the current PBKDF2 password hash schema', async () => {
  const statements = [];
  const db = {
    prepare(sql) {
      const statement = {
        sql,
        values: [],
        bind(...values) { this.values = values; return this; },
        async first() {
          if (sql.includes('INSERT INTO auth_rate_limits')) return { attempts: 1 };
          return null;
        },
        async run() { return { success: true }; },
        async all() { return { results: [] }; }
      };
      statements.push(statement);
      return statement;
    },
    async batch(batchStatements) {
      for (const statement of batchStatements) statements.push(statement);
      return batchStatements.map(() => ({ success: true }));
    }
  };
  const env = {
    APP_ENV: 'preview',
    PREVIEW_EMAIL_VERIFICATION_BYPASS: 'true',
    APP_ORIGIN: 'https://preview.example.test',
    DB: db
  };
  const response = await worker.fetch(new Request('https://preview.example.test/studio/api/auth/register', {
    method: 'POST',
    headers: { Origin: 'https://preview.example.test', 'Content-Type': 'application/json', 'CF-Connecting-IP': '192.0.2.10' },
    body: JSON.stringify({
      email: 'preview-new-user@example.test',
      password: 'a-strong-preview-password',
      displayName: 'Preview User',
      businessType: 'individual'
    })
  }), env);
  assert.equal(response.status, 201);
  const insert = statements.find(statement => statement.sql.includes('INSERT INTO users'));
  assert.ok(insert, 'registration must insert a user row');
  assert.match(insert.sql, /password_hash,display_name,business_name,business_type,status,email_verified_at/);
  assert.doesNotMatch(insert.sql, /salt|iterations/);
  assert.equal(insert.values.length, 10);
  assert.equal(insert.values[3], 'Preview User');
  assert.equal(insert.values[4], null);
  assert.equal(insert.values[2].startsWith('pbkdf2-sha256$100000$'), true);
});


test('store review authorization and transitions stay enforced server-side', async () => {
  const source = await readFile(new URL('../infrastructure/cloudflare/worker-template/src/index.mjs', import.meta.url), 'utf8');
  assert.match(source, /if \(!\['owner', 'admin'\]\.includes\(auth\.row\.role\)\)/);
  assert.match(source, /store_review_forbidden/);
  assert.ok(source.includes("path === '/admin/store-reviews'"));
  assert.ok(source.includes(String.raw`const storeReviewMatch = path.match(/^\/admin\/store-drafts\/([A-Za-z0-9-]+)\/review$/);`));
  assert.match(source, /approve: \{ from: \['submitted'\], to: 'approved'/);
  assert.match(source, /request_changes: \{ from: \['submitted'\], to: 'changes_requested'/);
  assert.match(source, /reject: \{ from: \['submitted'\], to: 'rejected'/);
});
), true);
  assert.match(insert.values[2], /^pbkdf2-sha256\$100000\$[A-Za-z0-9_-]+\$[A-Za-z0-9_-]+$/);
});


test('store review authorization and transitions stay enforced server-side', async () => {
  const source = await readFile(new URL('../infrastructure/cloudflare/worker-template/src/index.mjs', import.meta.url), 'utf8');
  assert.match(source, /if \(!\['owner', 'admin'\]\.includes\(auth\.row\.role\)\)/);
  assert.match(source, /store_review_forbidden/);
  assert.ok(source.includes("path === '/admin/store-reviews'"));
  assert.ok(source.includes(String.raw`const storeReviewMatch = path.match(/^\/admin\/store-drafts\/([A-Za-z0-9-]+)\/review$/);`));
  assert.match(source, /approve: \{ from: \['submitted'\], to: 'approved'/);
  assert.match(source, /request_changes: \{ from: \['submitted'\], to: 'changes_requested'/);
  assert.match(source, /reject: \{ from: \['submitted'\], to: 'rejected'/);
});
), true);
});


test('store review authorization and transitions stay enforced server-side', async () => {
  const source = await readFile(new URL('../infrastructure/cloudflare/worker-template/src/index.mjs', import.meta.url), 'utf8');
  assert.match(source, /if \(!\['owner', 'admin'\]\.includes\(auth\.row\.role\)\)/);
  assert.match(source, /store_review_forbidden/);
  assert.ok(source.includes("path === '/admin/store-reviews'"));
  assert.ok(source.includes(String.raw`const storeReviewMatch = path.match(/^\/admin\/store-drafts\/([A-Za-z0-9-]+)\/review$/);`));
  assert.match(source, /approve: \{ from: \['submitted'\], to: 'approved'/);
  assert.match(source, /request_changes: \{ from: \['submitted'\], to: 'changes_requested'/);
  assert.match(source, /reject: \{ from: \['submitted'\], to: 'rejected'/);
});
), true);
  assert.match(insert.values[2], /^pbkdf2-sha256\$100000\$[A-Za-z0-9_-]+\$[A-Za-z0-9_-]+$/);
});


test('store review authorization and transitions stay enforced server-side', async () => {
  const source = await readFile(new URL('../infrastructure/cloudflare/worker-template/src/index.mjs', import.meta.url), 'utf8');
  assert.match(source, /if \(!\['owner', 'admin'\]\.includes\(auth\.row\.role\)\)/);
  assert.match(source, /store_review_forbidden/);
  assert.ok(source.includes("path === '/admin/store-reviews'"));
  assert.ok(source.includes(String.raw`const storeReviewMatch = path.match(/^\/admin\/store-drafts\/([A-Za-z0-9-]+)\/review$/);`));
  assert.match(source, /approve: \{ from: \['submitted'\], to: 'approved'/);
  assert.match(source, /request_changes: \{ from: \['submitted'\], to: 'changes_requested'/);
  assert.match(source, /reject: \{ from: \['submitted'\], to: 'rejected'/);
});
