#!/usr/bin/env node
// Synthetic-only live acceptance test for the isolated QABS Preview Worker.
// Creates two clearly synthetic users and one synthetic store; never uses real mail or payment.
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';

const base = process.argv[2];
if (!base) throw new Error('Preview origin argument is required');
const origin = new URL(base);
if (origin.protocol !== 'https:' || origin.pathname !== '/' || origin.search || origin.hash) {
  throw new Error('Expected the approved HTTPS Preview origin only');
}

const suffix = `${process.env.GITHUB_RUN_ID || Date.now()}-${randomUUID()}`;
const originHeader = origin.origin;
const api = (path) => new URL(`/studio/api${path}`, origin);
const passwordA = `Qabs-preview-${randomUUID()}-Aa9!`;
const passwordB = `Qabs-preview-${randomUUID()}-Bb8!`;
const emailA = `qabs-preview-acceptance-a-${suffix}@example.invalid`;
const emailB = `qabs-preview-acceptance-b-${suffix}@example.invalid`;

async function request(path, { method = 'GET', body, cookie, csrf } = {}) {
  const headers = { Accept: 'application/json', Origin: originHeader };
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  if (cookie) headers.Cookie = cookie;
  if (csrf) headers['X-CSRF-Token'] = csrf;
  const response = await fetch(api(path), {
    method, headers, body: body === undefined ? undefined : JSON.stringify(body),
    redirect: 'manual', signal: AbortSignal.timeout(15000)
  });
  let payload = null;
  try { payload = await response.json(); } catch {}
  return { response, payload };
}

function sessionCookie(response) {
  const all = typeof response.headers.getSetCookie === 'function'
    ? response.headers.getSetCookie()
    : [response.headers.get('set-cookie') || ''];
  const value = all.find((item) => item.startsWith('qabs_preview_session='));
  assert.ok(value, 'expected secure preview session cookie');
  return value.split(';', 1)[0];
}

async function register(email, password, displayName) {
  const result = await request('/auth/register', {
    method: 'POST',
    body: { email, password, displayName, businessType: 'individual', role: 'admin', roles: ['owner', 'admin'] }
  });
  assert.equal(result.response.status, 201, `synthetic registration failed for ${email}: HTTP ${result.response.status}; payload=${JSON.stringify(result.payload)}`);
  assert.equal(result.payload?.previewEmailVerificationBypassed, true);
  return sessionCookie(result.response);
}

async function profile(cookie) {
  const result = await request('/me', { cookie });
  assert.equal(result.response.status, 200, `/me failed: HTTP ${result.response.status}`);
  assert.ok(result.payload?.csrfToken);
  return result.payload;
}

const cookieA = await register(emailA, passwordA, 'Synthetic Preview A');
const profileA = await profile(cookieA);
assert.equal(profileA.role, 'customer', 'public registration must ignore client-supplied privileged roles');
const created = await request('/store-drafts', {
  method: 'POST', cookie: cookieA, csrf: profileA.csrfToken,
  body: { name: `Synthetic Store ${suffix.slice(0, 8)}` }
});
assert.equal(created.response.status, 201, `store creation failed: HTTP ${created.response.status}`);
const storeId = created.payload?.store?.id;
assert.ok(storeId, 'store id must be returned');

const ownList = await request('/store-drafts', { cookie: cookieA });
assert.equal(ownList.response.status, 200);
assert.ok(ownList.payload?.stores?.some((store) => store.id === storeId));

const cookieB = await register(emailB, passwordB, 'Synthetic Preview B');
const profileB = await profile(cookieB);
const foreignList = await request('/store-drafts', { cookie: cookieB });
const reviewerQueueAsCustomer = await request('/admin/store-reviews', { cookie: cookieB });
assert.equal(reviewerQueueAsCustomer.response.status, 403, 'customer must not access the reviewer queue');
assert.equal(foreignList.response.status, 200);
assert.equal(foreignList.payload?.stores?.some((store) => store.id === storeId), false);

const foreignUpdate = await request(`/store-drafts/${storeId}`, {
  method: 'PATCH', cookie: cookieB, csrf: profileB.csrfToken,
  body: { name: 'Unauthorized cross-tenant update' }
});
assert.equal(foreignUpdate.response.status, 404);

const customerQueue = await request('/admin/store-reviews', { cookie: cookieA });
assert.equal(customerQueue.response.status, 403, 'customer must not access the admin review queue');
const customerReview = await request(`/admin/store-drafts/${storeId}/review`, {
  method: 'POST', cookie: cookieA, csrf: profileA.csrfToken,
  body: { action: 'approve' }
});
assert.equal(customerReview.response.status, 403, 'customer must not approve stores');

const csrfRejectedUpdate = await request(`/store-drafts/${storeId}`, {
  method: 'PATCH', cookie: cookieA,
  body: { name: 'CSRF bypass attempt' }
});
assert.equal(csrfRejectedUpdate.response.status, 403, 'store mutation must require a valid CSRF token');

const submitted = await request(`/store-drafts/${storeId}/submit`, {
  method: 'POST', cookie: cookieA, csrf: profileA.csrfToken
});
assert.equal(submitted.response.status, 200);
assert.equal(submitted.payload?.store?.status, 'submitted');

const csrfRejectedLogout = await request('/auth/logout', {
  method: 'POST', cookie: cookieA, csrf: 'invalid-csrf-token'
});
assert.equal(csrfRejectedLogout.response.status, 403, 'logout must reject an invalid CSRF token');

const logout = await request('/auth/logout', {
  method: 'POST', cookie: cookieA, csrf: profileA.csrfToken
});
assert.equal(logout.response.status, 200);
const revoked = await request('/me', { cookie: cookieA });
assert.equal(revoked.response.status, 401);

const login = await request('/auth/login', {
  method: 'POST', body: { email: emailA, password: passwordA }
});
assert.equal(login.response.status, 200);
const loginCookie = sessionCookie(login.response);
const loggedInProfile = await profile(loginCookie);
const loginLogout = await request('/auth/logout', {
  method: 'POST', cookie: loginCookie, csrf: loggedInProfile.csrfToken
});
assert.equal(loginLogout.response.status, 200);

console.log('PASS synthetic signup A/B, privileged-role escalation denial, customer reviewer-queue/approval denial, CSRF enforcement, session bootstrap, store create/list/submit, cross-tenant read/write denial, login, logout and session revocation.');
console.log('Synthetic records remain in the isolated Preview D1 for audit; no real email or payment was used.');
