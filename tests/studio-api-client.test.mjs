import test from 'node:test';
import assert from 'node:assert/strict';
import { createStudioApi, StudioApiError } from '../src/services/studioApi.mjs';
const json = (status, payload) => ({ ok: status >= 200 && status < 300, status, headers: { get: () => 'application/json' }, json: async () => payload });
test('uses same-origin cookie session without bearer tokens', async () => {
  const calls = [];
  const api = createStudioApi({ fetchImpl: async (url, options) => { calls.push({url, options}); return json(200, {ok:true}); } });
  await api.config(); await api.workspaceStores('workspace-demo', { kind: 'digital' });
  assert.deepEqual(calls.map(x=>x.url), ['/studio/api/config','/studio/api/workspace-stores?workspace_id=workspace-demo&kind=digital']);
  assert.ok(calls.every(x=>x.options.credentials==='same-origin' && x.options.redirect==='error'));
  assert.ok(calls.every(x=>!new Headers(x.options.headers).has('Authorization')));
});
test('fetches CSRF state before mutations', async () => {
  const calls = [];
  const api = createStudioApi({ fetchImpl: async (url, options) => {
    calls.push({url, options});
    return url.endsWith('/csrf') ? json(200,{csrfToken:'csrf-test-only'}) : json(201,{ok:true});
  }});
  await api.createStoreDraft({name:'Demo'});
  assert.deepEqual(calls.map(x=>x.url), ['/studio/api/auth/csrf','/studio/api/store-drafts']);
  assert.equal(new Headers(calls[1].options.headers).get('X-CSRF-Token'),'csrf-test-only');
});
test('blocks mutation when CSRF bootstrap is unauthorized', async () => {
  const calls = [];
  const api = createStudioApi({ fetchImpl: async url => { calls.push(url); return json(401,{error:'csrf_bootstrap_required'}); } });
  await assert.rejects(api.createRequest({title:'blocked'}), e=>e instanceof StudioApiError && e.status===401);
  assert.deepEqual(calls,['/studio/api/auth/csrf']);
});
test('surfaces structured API errors', async () => {
  const api = createStudioApi({ fetchImpl: async ()=>json(403,{message:'origin_rejected'}) });
  await assert.rejects(api.listRequests(),e=>e instanceof StudioApiError && e.status===403 && e.message==='origin_rejected');
});

test('login and registration do not require an existing CSRF session', async () => {
  const calls = [];
  const api = createStudioApi({ fetchImpl: async (url, options) => { calls.push({url, options}); return url.endsWith('/csrf') ? json(200,{csrfToken:'csrf-test-only'}) : json(200,{ok:true}); } });
  await api.login({email:'demo@example.test',password:'not-a-real-password'});
  await api.register({email:'new@example.test',password:'not-a-real-password'});
  assert.deepEqual(calls.map(x=>x.url), ['/studio/api/auth/csrf','/studio/api/auth/login','/studio/api/auth/signup']);
  assert.ok(calls.slice(1).every(x=>new Headers(x.options.headers).get('X-CSRF-Token')==='csrf-test-only'));
});

test('password recovery uses unauthenticated same-origin endpoints', async () => {
  const calls = [];
  const api = createStudioApi({ fetchImpl: async (url, options) => {
    calls.push({ url, options });
    return json(200, url.endsWith('/auth/csrf') ? { csrfToken: 'csrf-test-only' } : url.endsWith('/password/forgot') ? { accepted: true } : { ok: true });
  }});
  const result = await api.requestPasswordReset('owner@example.test');
  assert.equal(result.accepted, true);
  await api.resetPassword({ token: 'a'.repeat(64), password: 'a-strong-test-password' });
  assert.deepEqual(calls.map(call => call.url), [
    '/studio/api/auth/csrf',
    '/studio/api/auth/password/forgot',
    '/studio/api/auth/password/reset'
  ]);
  assert.ok(calls.every(call => call.options.credentials === 'same-origin'));
  assert.ok(calls.slice(1).every(call => new Headers(call.options.headers).get('X-CSRF-Token') === 'csrf-test-only'));
});

test('rejects preview.qabs1.store because this client is portal-only', async () => {
  let called = false;
  const api = createStudioApi({
    locationLike: { hostname: 'preview.qabs1.store' },
    fetchImpl: async () => { called = true; return json(200, { ok: true }); }
  });
  await assert.rejects(api.me(), error => error.message.includes('approved same-origin'));
  assert.equal(called, false);
});

test('blocks authentication and data mutations outside the portal host', async () => {
  const calls = [];
  const api = createStudioApi({
    locationLike: { hostname: 'preview.qabs1.store' },
    fetchImpl: async (url) => { calls.push(url); return json(200, { ok: true }); }
  });
  await assert.rejects(api.login({ email: 'demo@example.test', password: 'not-a-real-password' }), error => error.message.includes('approved same-origin'));
  await assert.rejects(api.register({ email: 'new@example.test', password: 'not-a-real-password' }), error => error.message.includes('approved same-origin'));
  await assert.rejects(api.createStoreDraft({ name: 'blocked' }), error => error.message.includes('approved same-origin'));
  assert.deepEqual(calls, []);
});

test('blocks unapproved cross-origin hosts before making a request', async () => {
  let called = false;
  const api = createStudioApi({
    locationLike: { hostname: 'untrusted.example.test' },
    fetchImpl: async () => { called = true; return json(200, { ok: true }); }
  });
  await assert.rejects(api.me(), error => error.message.includes('approved same-origin'));
  assert.equal(called, false);
});

test('clears stale CSRF state after an unauthorized response', async () => {
  let meCount = 0;
  const api = createStudioApi({ fetchImpl: async (url) => {
    if (url.endsWith('/csrf')) { meCount++; return json(200, { csrfToken: 'csrf-test' }); }
    if (url.endsWith('/requests')) return json(401, { error: 'authentication_required' });
    return json(200, { ok: true });
  }});
  await assert.rejects(api.createRequest({ title: 'one' }), e => e.status === 401);
  await assert.rejects(api.createRequest({ title: 'two' }), e => e.status === 401);
  assert.equal(meCount, 2);
});


test('server authentication bootstraps the same-origin profile after login', async () => {
  const calls = [];
  const api = createStudioApi({ fetchImpl: async (url, options) => {
    calls.push({ url, options });
    if (url.endsWith('/auth/csrf')) return json(200, { csrfToken: 'csrf-login' });
    if (url.endsWith('/auth/login')) return json(200, { ok: true });
    if (url.endsWith('/me')) return json(200, { id: 'user-123', email: 'owner@example.test', role: 'client', csrf: 'csrf-after-login' });
    return json(200, { ok: true });
  }});
  await api.login({ email: 'owner@example.test', password: 'not-a-real-password' });
  const profile = await api.me();
  assert.equal(profile.id, 'user-123');
  assert.equal(profile.email, 'owner@example.test');
  assert.deepEqual(calls.map(call => call.url), ['/studio/api/auth/csrf', '/studio/api/auth/login', '/studio/api/auth/me']);
  assert.ok(calls.every(call => call.options.credentials === 'same-origin'));
  assert.ok(calls.every(call => !new Headers(call.options.headers).has('Authorization')));
});

test('exposes non-store formation and service workflows through the same-origin API', async () => {
  const calls = [];
  const api = createStudioApi({ fetchImpl: async (url, options) => {
    calls.push({ url, options });
    if (url.endsWith('/csrf')) return json(200, { csrfToken: 'csrf-services' });
    return json(200, { ok: true });
  }});
  await api.listServiceCatalog();
  await api.listFormationDocuments('formation-123');
  await api.submitFormationSelection({ attempt_id: '123e4567-e89b-12d3-a456-426614174000', entity: 'LLC', state: 'WY', company_name: 'Example LLC', activity: 'Software services', package: 'starter', addons: [] });
  await api.listAdminRequests({ status: 'pending', q: 'formation' });
  await api.updateRequestStatus('123e4567-e89b-12d3-a456-426614174001', { revision: 1, status: 'needs_information' });
  assert.deepEqual(calls.map(call => call.url), [
    '/studio/api/services/catalog',
    '/studio/api/formation-documents?request=formation-123',
    '/studio/api/auth/csrf',
    '/studio/api/formation-selections',
    '/studio/api/admin/requests',
    '/studio/api/requests/123e4567-e89b-12d3-a456-426614174001/status'
  ]);
  for (const call of calls.filter(call => !call.url.endsWith('/me') && call.options.method !== 'GET')) {
    assert.equal(new Headers(call.options.headers).get('X-CSRF-Token'), 'csrf-services');
    assert.equal(call.options.credentials, 'same-origin');
  }
});

test('PR preview host still requires same-origin CSRF before mutations', async () => {
  const calls = [];
  const api = createStudioApi({
    locationLike: { hostname: 'qabs-pr164-frontend-preview.pages.dev' },
    fetchImpl: async (url, options) => {
      calls.push({ url, options });
      return url.endsWith('/csrf') ? json(200, { csrfToken: 'preview-csrf' }) : json(201, { ok: true });
    }
  });
  await api.createPlatformStore({ name: 'Preview Store' });
  assert.deepEqual(calls.map(call => call.url), [
    '/studio/api/auth/csrf',
    '/studio/api/platform/stores'
  ]);
  assert.equal(new Headers(calls[1].options.headers).get('X-CSRF-Token'), 'preview-csrf');
  assert.equal(calls.every(call => call.options.credentials === 'same-origin'), true);
});
