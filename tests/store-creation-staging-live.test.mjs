import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';

const BASE = (process.env.STAGING_BASE_URL || 'https://staging.qabs1.store').replace(/\/$/, '');
const RUN = `${process.env.GITHUB_RUN_ID || 'manual'}-${process.env.GITHUB_RUN_ATTEMPT || '1'}-${randomUUID().slice(0, 8)}`;
const slug = `ci-live-${RUN}`.toLowerCase().replace(/[^a-z0-9-]/g, '-').slice(0, 78);
const accounts = {
  a: { email: `qabs-ci-a-${RUN}@example.test`, password: 'Qabs-CI-Test-Password-A-2026!' },
  b: { email: `qabs-ci-b-${RUN}@example.test`, password: 'Qabs-CI-Test-Password-B-2026!' }
};

const SESSION_COOKIE = 'qabs_staging_session';
const CSRF_COOKIE = '__Host-qabs_csrf';
const CSRF_HEADER = 'x-csrf-token';

function setCookieHeaders(response) {
  if (typeof response.headers.getSetCookie === 'function') return response.headers.getSetCookie();
  const combined = response.headers.get('set-cookie') || '';
  return combined ? combined.split(/,(?=[^;,]+=)/) : [];
}

class StagingClient {
  constructor() {
    this.cookies = new Map();
  }

  cookieHeader() {
    return [...this.cookies].map(([name, value]) => `${name}=${value}`).join('; ');
  }

  csrfToken() {
    return this.cookies.get(CSRF_COOKIE) || '';
  }

  absorbCookies(response) {
    for (const header of setCookieHeaders(response)) {
      const pair = header.split(';', 1)[0];
      const separator = pair.indexOf('=');
      if (separator < 1) continue;
      const name = pair.slice(0, separator).trim();
      const value = pair.slice(separator + 1).trim();
      if (!value) this.cookies.delete(name);
      else this.cookies.set(name, value);
    }
  }

  async call(path, { method = 'GET', payload } = {}) {
    const headers = {
      origin: BASE,
      accept: 'application/json',
      ...(payload ? { 'content-type': 'application/json' } : {})
    };
    const cookie = this.cookieHeader();
    if (cookie) headers.cookie = cookie;

    if (!['GET', 'HEAD', 'OPTIONS'].includes(method.toUpperCase())) {
      const token = this.csrfToken();
      assert.ok(token, 'CSRF bootstrap must run before every state-changing request');
      headers[CSRF_HEADER] = token;
    }

    const response = await fetch(`${BASE}${path}`, {
      method,
      headers,
      ...(payload ? { body: JSON.stringify(payload) } : {})
    });
    this.absorbCookies(response);
    let body = {};
    try { body = await response.json(); } catch {}
    return { status: response.status, body };
  }

  async bootstrapCsrf() {
    const response = await fetch(`${BASE}/login`, {
      method: 'GET',
      headers: { accept: 'text/html' }
    });
    this.absorbCookies(response);
    assert.equal(response.status, 200, `CSRF bootstrap expected HTTP 200, got ${response.status}`);
    assert.ok(this.csrfToken(), 'GET /login must issue the CSRF cookie');
  }

  async createAndLogin(account) {
    await this.bootstrapCsrf();

    const signup = await this.call('/api/auth/signup', { method: 'POST', payload: account });
    expectStatus(signup, 200, 'signup');
    assert.equal(signup.body.ok, true, 'signup response must confirm success');

    const login = await this.call('/api/auth/login', { method: 'POST', payload: account });
    expectStatus(login, 200, 'login');
    assert.equal(login.body.ok, true, 'login response must confirm success');

    const sessionCookie = this.cookies.get(SESSION_COOKIE);
    assert.ok(sessionCookie, 'login must set the staging session cookie');

    const current = await this.call('/api/auth/me');
    expectStatus(current, 200, 'session verification');
    assert.ok(current.body.user?.id, 'session endpoint must return the authenticated user');
  }
}

function expectStatus(result, expected, label) {
  assert.equal(
    result.status,
    expected,
    `${label}: expected HTTP ${expected}, got ${result.status}; error=${result.body?.error || 'none'}`
  );
}

function skipWithout(t, ready, reason) {
  if (ready) return false;
  t.skip(reason);
  return true;
}

test('Staging live: nine store creation and tenant-isolation checks', async t => {
  assert.match(BASE, /^https:\/\//, 'Staging test must use HTTPS');

  const clientA = new StagingClient();
  const clientB = new StagingClient();
  let accountAReady = false;
  let accountBReady = false;
  let storeId;

  await t.test('1. Create first test account and log in', async () => {
    await clientA.createAndLogin(accounts.a);
    accountAReady = true;
  });

  await t.test('2. POST creates a store as draft', async t => {
    if (skipWithout(t, accountAReady, 'first account registration/login did not complete')) return;
    const result = await clientA.call('/api/platform/stores', {
      method: 'POST',
      payload: { name: `QABS CI Test Store ${RUN}`, slug }
    });
    expectStatus(result, 201, 'create store');
    assert.equal(result.body.store?.status, 'draft');
    storeId = result.body.store?.id;
    assert.ok(storeId);
  });

  await t.test('3. GET store confirms persisted draft status', async t => {
    if (skipWithout(t, accountAReady && Boolean(storeId), 'store creation did not complete')) return;
    const result = await clientA.call(`/api/platform/stores/${encodeURIComponent(storeId)}`);
    expectStatus(result, 200, 'get store');
    assert.equal(result.body.store?.status, 'draft');
  });

  await t.test('4. GET list returns the first account store', async t => {
    if (skipWithout(t, accountAReady && Boolean(storeId), 'store creation did not complete')) return;
    const result = await clientA.call('/api/platform/stores');
    expectStatus(result, 200, 'first account store list');
    assert.ok(result.body.stores.some(store => store.id === storeId));
  });

  await t.test('5. Second test account has an isolated empty list', async () => {
    await clientB.createAndLogin(accounts.b);
    accountBReady = true;
    const result = await clientB.call('/api/platform/stores');
    expectStatus(result, 200, 'second account store list');
    assert.deepEqual(result.body, { stores: [] });
  });

  await t.test('6. Second account cannot read first account store', async t => {
    if (skipWithout(t, accountAReady && accountBReady && Boolean(storeId), 'both account sessions and first store are required')) return;
    const result = await clientB.call(`/api/platform/stores/${encodeURIComponent(storeId)}`);
    expectStatus(result, 404, 'cross-account store read');
    assert.deepEqual(result.body, { error: 'NOT_FOUND' });
  });

  await t.test('7. Duplicate slug is rejected with 409', async t => {
    if (skipWithout(t, accountAReady && Boolean(storeId), 'first account and first store are required')) return;
    const result = await clientA.call('/api/platform/stores', {
      method: 'POST',
      payload: { name: `Different name ${RUN}`, slug }
    });
    expectStatus(result, 409, 'duplicate slug');
    assert.deepEqual(result.body, { error: 'STORE_SLUG_EXISTS' });
  });

  await t.test('8. Missing required slug is rejected with 400', async t => {
    if (skipWithout(t, accountAReady, 'first account session is required')) return;
    const result = await clientA.call('/api/platform/stores', {
      method: 'POST',
      payload: { name: `Missing slug ${RUN}` }
    });
    expectStatus(result, 400, 'missing slug');
    assert.deepEqual(result.body, { error: 'INVALID_STORE' });
  });

  await t.test('9. Rejected requests do not create additional store records', async t => {
    if (skipWithout(t, accountAReady && Boolean(storeId), 'first account and first store are required')) return;
    const result = await clientA.call('/api/platform/stores');
    expectStatus(result, 200, 'store list after rejected requests');
    assert.equal(result.body.stores.length, 1);
    assert.equal(result.body.stores.filter(store => store.slug === slug).length, 1);
  });
});
