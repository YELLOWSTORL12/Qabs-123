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

async function call(path, { method = 'GET', payload, cookie } = {}) {
  const response = await fetch(`${BASE}${path}`, {
    method,
    headers: {
      origin: BASE,
      accept: 'application/json',
      ...(payload ? { 'content-type': 'application/json' } : {}),
      ...(cookie ? { cookie } : {})
    },
    ...(payload ? { body: JSON.stringify(payload) } : {})
  });
  let body = {};
  try { body = await response.json(); } catch {}
  return { status: response.status, body, response };
}

function sessionCookie(response) {
  const values = typeof response.headers.getSetCookie === 'function'
    ? response.headers.getSetCookie()
    : [response.headers.get('set-cookie') || ''];
  const cookie = values.find(value => /(?:^|;\s*)qabs_session=/.test(value)) || values[0];
  assert.ok(cookie, 'authentication response must set a session cookie');
  return cookie.split(';', 1)[0];
}

async function createAndLogin(account) {
  const signup = await call('/api/auth/signup', { method: 'POST', payload: account });
  assert.equal(signup.status, 200, JSON.stringify(signup.body));
  const login = await call('/api/auth/login', { method: 'POST', payload: account });
  assert.equal(login.status, 200, JSON.stringify(login.body));
  return sessionCookie(login.response);
}

test('Staging live: nine store creation and tenant-isolation checks', async t => {
  assert.match(BASE, /^https:\/\//, 'Staging test must use HTTPS');
  let cookieA;
  let cookieB;
  let storeId;
  let listBeforeRejects;

  await t.test('1. Create first test account and log in', async () => {
    cookieA = await createAndLogin(accounts.a);
    assert.ok(cookieA);
  });

  await t.test('2. POST creates a store as draft', async () => {
    const result = await call('/api/platform/stores', {
      method: 'POST', cookie: cookieA,
      payload: { name: `QABS CI Test Store ${RUN}`, slug }
    });
    assert.equal(result.status, 201, JSON.stringify(result.body));
    assert.equal(result.body.store?.status, 'draft');
    storeId = result.body.store?.id;
    assert.ok(storeId);
  });

  await t.test('3. GET store confirms persisted draft status', async () => {
    const result = await call(`/api/platform/stores/${encodeURIComponent(storeId)}`, { cookie: cookieA });
    assert.equal(result.status, 200, JSON.stringify(result.body));
    assert.equal(result.body.store?.status, 'draft');
  });

  await t.test('4. GET list returns the first account store', async () => {
    const result = await call('/api/platform/stores', { cookie: cookieA });
    assert.equal(result.status, 200, JSON.stringify(result.body));
    assert.ok(result.body.stores.some(store => store.id === storeId));
  });

  await t.test('5. Second test account has an isolated empty list', async () => {
    cookieB = await createAndLogin(accounts.b);
    const result = await call('/api/platform/stores', { cookie: cookieB });
    assert.equal(result.status, 200, JSON.stringify(result.body));
    assert.deepEqual(result.body, { stores: [] });
  });

  await t.test('6. Second account cannot read first account store', async () => {
    const result = await call(`/api/platform/stores/${encodeURIComponent(storeId)}`, { cookie: cookieB });
    assert.equal(result.status, 404, JSON.stringify(result.body));
    assert.deepEqual(result.body, { error: 'NOT_FOUND' });
  });

  await t.test('7. Duplicate slug is rejected with 409', async () => {
    const result = await call('/api/platform/stores', {
      method: 'POST', cookie: cookieA,
      payload: { name: `Different name ${RUN}`, slug }
    });
    assert.equal(result.status, 409, JSON.stringify(result.body));
    assert.deepEqual(result.body, { error: 'STORE_SLUG_EXISTS' });
  });

  await t.test('8. Missing required slug is rejected with 400', async () => {
    const result = await call('/api/platform/stores', {
      method: 'POST', cookie: cookieA,
      payload: { name: `Missing slug ${RUN}` }
    });
    assert.equal(result.status, 400, JSON.stringify(result.body));
    assert.deepEqual(result.body, { error: 'INVALID_STORE' });
  });

  await t.test('9. Rejected requests do not create additional store records', async () => {
    const result = await call('/api/platform/stores', { cookie: cookieA });
    assert.equal(result.status, 200, JSON.stringify(result.body));
    listBeforeRejects = result.body.stores.length;
    assert.equal(listBeforeRejects, 1);
    assert.equal(result.body.stores.filter(store => store.slug === slug).length, 1);
  });
});
