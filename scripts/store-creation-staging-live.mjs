import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';

const base = (process.env.STAGING_BASE_URL || 'https://staging.qabs1.store').replace(/\/$/, '');
const origin = base;
const password = 'Qabs-Staging-Test-2026!';

function cookiePair(setCookie) {
  assert.ok(setCookie, 'expected Set-Cookie');
  return setCookie.split(';', 1)[0];
}
async function bootstrapCsrf() {
  const response = await fetch(base + '/api/auth/csrf', { headers: { Accept: 'application/json' } });
  const body = await response.json();
  assert.equal(response.status, 200, JSON.stringify(body));
  assert.equal(typeof body.csrfToken, 'string');
  return { token: body.csrfToken, cookie: cookiePair(response.headers.get('set-cookie')) };
}
async function post(path, payload, auth) {
  const response = await fetch(base + path, {
    method: 'POST',
    headers: {
      Accept: 'application/json',
      'Content-Type': 'application/json',
      Origin: origin,
      Cookie: auth.cookie,
      'X-CSRF-Token': auth.token
    },
    body: JSON.stringify(payload)
  });
  const text = await response.text();
  let body = null;
  try { body = JSON.parse(text); } catch {}
  return { status: response.status, body, setCookie: response.headers.get('set-cookie') };
}
async function get(path, auth) {
  const response = await fetch(base + path, {
    headers: { Accept: 'application/json', Origin: origin, Cookie: auth.cookie }
  });
  const text = await response.text();
  let body = null;
  try { body = JSON.parse(text); } catch {}
  return { status: response.status, body };
}

test('PR #164 live Staging store creation, CSRF, and tenant isolation', async t => {
  const emailA = 'qabs-pr164-a-' + randomUUID() + '@example.test';
  const emailB = 'qabs-pr164-b-' + randomUUID() + '@example.test';
  const slug = 'qabs-pr164-' + randomUUID().replaceAll('-', '').slice(0, 16);
  let authA = await bootstrapCsrf();
  const signupA = await post('/api/auth/signup', { email: emailA, password }, authA);
  await t.test('1. signup issues session', () => {
    assert.equal(signupA.status, 200, JSON.stringify(signupA.body));
    assert.equal(signupA.body?.ok, true);
    assert.ok(signupA.setCookie);
  });
  authA.cookie += '; ' + cookiePair(signupA.setCookie);

  const loginA = await post('/api/auth/login', { email: emailA, password }, authA);
  await t.test('2. login accepts matching CSRF cookie and header', () => {
    assert.equal(loginA.status, 200, JSON.stringify(loginA.body));
    assert.equal(loginA.body?.ok, true);
    assert.ok(loginA.setCookie);
  });
  authA.cookie = authA.cookie.split(';').filter(part => !part.trim().startsWith('qabs_staging_session=')).join('; ') + '; ' + cookiePair(loginA.setCookie);

  const meA = await get('/api/auth/me', authA);
  await t.test('3. authenticated session resolves current user', () => {
    assert.equal(meA.status, 200, JSON.stringify(meA.body));
    assert.equal(meA.body?.user?.email, emailA);
  });

  const create = await post('/api/platform/stores', { name: 'PR164 Test Store', slug }, authA);
  const storeId = create.body?.store?.id;
  await t.test('4. store creation returns draft', () => {
    assert.equal(create.status, 201, JSON.stringify(create.body));
    assert.equal(create.body?.store?.status, 'draft');
    assert.equal(create.body?.store?.slug, slug);
    assert.ok(storeId);
  });

  const read = await get('/api/platform/stores/' + encodeURIComponent(storeId), authA);
  await t.test('5. owner can read created store', () => {
    assert.equal(read.status, 200, JSON.stringify(read.body));
    assert.equal(read.body?.store?.id, storeId);
    assert.equal(read.body?.store?.status, 'draft');
  });

  const listA = await get('/api/platform/stores', authA);
  await t.test('6. owner store list contains created store', () => {
    assert.equal(listA.status, 200, JSON.stringify(listA.body));
    assert.ok(listA.body?.stores?.some(store => store.id === storeId));
  });

  const csrfB = await bootstrapCsrf();
  const signupB = await post('/api/auth/signup', { email: emailB, password }, csrfB);
  const authB = { token: csrfB.token, cookie: csrfB.cookie + '; ' + cookiePair(signupB.setCookie) };
  const listB = await get('/api/platform/stores', authB);
  await t.test('7. second user receives an empty isolated store list', () => {
    assert.equal(signupB.status, 200, JSON.stringify(signupB.body));
    assert.equal(listB.status, 200, JSON.stringify(listB.body));
    assert.deepEqual(listB.body?.stores, []);
  });

  const crossRead = await get('/api/platform/stores/' + encodeURIComponent(storeId), authB);
  await t.test('8. second user cannot read the first user store', () => {
    assert.equal(crossRead.status, 404, JSON.stringify(crossRead.body));
    assert.equal(crossRead.body?.error, 'NOT_FOUND');
  });

  const duplicate = await post('/api/platform/stores', { name: 'Different Name', slug }, authA);
  const missingSlug = await post('/api/platform/stores', { name: 'Missing Slug Store' }, authA);
  const listAfterRejects = await get('/api/platform/stores', authA);
  await t.test('9. duplicate slug and missing slug are rejected without list mutation', () => {
    assert.equal(duplicate.status, 409, JSON.stringify(duplicate.body));
    assert.equal(duplicate.body?.error, 'STORE_SLUG_EXISTS');
    assert.equal(missingSlug.status, 400, JSON.stringify(missingSlug.body));
    assert.equal(missingSlug.body?.error, 'INVALID_STORE');
    assert.equal(listAfterRejects.status, 200, JSON.stringify(listAfterRejects.body));
    assert.equal(listAfterRejects.body?.stores?.filter(store => store.slug === slug).length, 1);
  console.log('STAGING_ACCEPTANCE_HTTP ' + JSON.stringify({
    signup: { status: signupA.status, body: { ok: signupA.body?.ok === true, userCreated: Boolean(signupA.body?.user?.id) } },
    login: { status: loginA.status, body: { ok: loginA.body?.ok === true, authenticated: Boolean(loginA.body?.user?.id) } },
    me: { status: meA.status, body: { authenticated: Boolean(meA.body?.user?.id), role: meA.body?.user?.role || null } },
    createStore: { status: create.status, body: { storeId: storeId || null, status: create.body?.store?.status || null, slug: create.body?.store?.slug || null } },
    getStore: { status: read.status, body: { found: Boolean(read.body?.store?.id), status: read.body?.store?.status || null } },
    listOwn: { status: listA.status, body: { count: listA.body?.stores?.length ?? null, containsCreatedStore: Boolean(listA.body?.stores?.some(store => store.id === storeId)) } },
    secondUserList: { status: listB.status, body: { count: listB.body?.stores?.length ?? null } },
    crossTenantRead: { status: crossRead.status, body: crossRead.body },
    duplicateSlug: { status: duplicate.status, body: duplicate.body },
    missingSlug: { status: missingSlug.status, body: missingSlug.body },
    finalList: { status: listAfterRejects.status, body: { count: listAfterRejects.body?.stores?.length ?? null, slugCount: listAfterRejects.body?.stores?.filter(store => store.slug === slug).length ?? null } }
  }));
  });
});
