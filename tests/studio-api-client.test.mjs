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
  assert.deepEqual(calls.map(x=>x.url), ['/studio/api/auth/csrf','/studio/api/auth/login','/studio/api/auth/csrf','/studio/api/auth/signup']);
  assert.ok(calls.filter(x => x.options.method === 'POST').every(x=>new Headers(x.options.headers).get('X-CSRF-Token')==='csrf-test-only'));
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

test('allows the isolated preview hostname with same-origin cookie credentials', async () => {
  const calls = [];
  const api = createStudioApi({
    locationLike: { hostname: 'preview.qabs1.store' },
    fetchImpl: async (url, options) => {
      calls.push({ url, options });
      return json(200, { id: 'preview-user', email: 'preview@example.test', csrfToken: 'preview-csrf' });
    }
  });
  const profile = await api.me();
  assert.equal(profile.id, 'preview-user');
  assert.equal(calls[0].url, '/studio/api/auth/me');
  assert.equal(calls[0].options.credentials, 'same-origin');
});

test('protects preview authentication and every mutation with CSRF', async () => {
  const calls = [];
  const api = createStudioApi({
    locationLike: { hostname: 'preview.qabs1.store' },
    fetchImpl: async (url, options) => {
      calls.push({ url, options });
      return json(200, url.endsWith('/auth/csrf') ? { csrfToken: 'preview-csrf' } : { ok: true });
    }
  });
  await api.login({ email: 'preview@example.test', password: 'test-password' });
  await api.register({ email: 'new@example.test', password: 'test-password' });
  await api.createStoreDraft({ name: 'preview draft' });
  assert.deepEqual(calls.map(call => call.url), [
    '/studio/api/auth/csrf', '/studio/api/auth/login',
    '/studio/api/auth/csrf', '/studio/api/auth/signup',
    '/studio/api/auth/csrf', '/studio/api/store-drafts'
  ]);
  for (const call of calls.filter(call => call.options.method === 'POST'))
    assert.equal(new Headers(call.options.headers).get('X-CSRF-Token'), 'preview-csrf');
  assert.ok(calls.every(call => call.options.credentials === 'same-origin'));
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


test('creates workspace store drafts through same-origin CSRF-protected endpoints', async () => {
  const calls = [];
  const api = createStudioApi({ fetchImpl: async (url, options) => {
    calls.push({ url, options });
    if (url.endsWith('/auth/csrf')) return json(200, { csrfToken: 'csrf-workspace' });
    return json(201, { ok: true });
  }});
  await api.projectCatalog();
  await api.createProjectWorkspace({ name: 'QABS Workspace', display_name: 'Owner' });
  await api.createWorkspaceStore({
    workspace_id: '123e4567-e89b-12d3-a456-426614174000',
    attempt_id: '123e4567-e89b-12d3-a456-426614174001',
    name: 'Preview store',
    description: 'Digital products',
    template_key: 'digital-store',
    store_setup: { kind: 'digital', language: 'ar', country: 'GB', currency: 'GBP', time_zone: 'Asia/Aden' }
  });
  assert.deepEqual(calls.map(call => call.url), [
    '/studio/api/project-catalog',
    '/studio/api/auth/csrf',
    '/studio/api/project-workspaces',
    '/studio/api/workspace-stores'
  ]);
  assert.ok(calls.every(call => call.options.credentials === 'same-origin' && call.options.redirect === 'error'));
  for (const call of calls.filter(call => call.options.method === 'POST')) {
    assert.equal(new Headers(call.options.headers).get('X-CSRF-Token'), 'csrf-workspace');
  }
  assert.ok(calls.every(call => !new Headers(call.options.headers).has('Authorization')));
});


test('lists service requests with encoded filters through the same-origin API', async () => {
  const calls = [];
  const api = createStudioApi({ fetchImpl: async (url, options) => {
    calls.push({ url, options });
    return json(200, { requests: [] });
  }});
  await api.listServiceRequests({ service: 'formation', status: 'under_review', page: 2, workspace_id: 'workspace id' });
  assert.equal(calls[0].url, '/studio/api/services/requests?service=formation&status=under_review&page=2&workspace_id=workspace+id');
  assert.equal(calls[0].options.credentials, 'same-origin');
});

test('creates and submits service requests with CSRF protection', async () => {
  const calls = [];
  const api = createStudioApi({ fetchImpl: async (url, options) => {
    calls.push({ url, options });
    if (url.endsWith('/auth/csrf')) return json(200, { csrfToken: 'csrf-service-test' });
    return json(200, { request: { id: '123e4567-e89b-12d3-a456-426614174000' } });
  }});
  const payload = {
    service: 'formation',
    title: 'Example LLC formation',
    payload: { company_name: 'Example LLC', state: 'WY', activity: 'Software services' },
    attempt_id: '123e4567-e89b-12d3-a456-426614174001'
  };
  await api.createServiceRequest(payload);
  await api.submitServiceRequest('123e4567-e89b-12d3-a456-426614174000', 1);
  assert.deepEqual(calls.map(call => call.url), [
    '/studio/api/auth/csrf',
    '/studio/api/services/requests',
    '/studio/api/services/requests/123e4567-e89b-12d3-a456-426614174000/submit'
  ]);
  for (const call of calls.slice(1)) {
    assert.equal(new Headers(call.options.headers).get('X-CSRF-Token'), 'csrf-service-test');
    assert.equal(call.options.credentials, 'same-origin');
  }
  assert.deepEqual(JSON.parse(calls[1].options.body), payload);
  assert.deepEqual(JSON.parse(calls[2].options.body), { revision: 1, confirm: true });
});


test('updates service request drafts with the current revision and CSRF token', async () => {
  const calls = [];
  const api = createStudioApi({ fetchImpl: async (url, options) => {
    calls.push({ url, options });
    if (url.endsWith('/auth/csrf')) return json(200, { csrfToken: 'csrf-service-edit' });
    return json(200, { saved: true });
  }});
  const details = { revision: 3, title: 'Updated LLC request', payload: { company_name: 'Updated LLC', state: 'WY', activity: 'Updated activity' } };
  await api.updateServiceRequest('123e4567-e89b-12d3-a456-426614174000', details);
  assert.deepEqual(calls.map(call => call.url), [
    '/studio/api/auth/csrf',
    '/studio/api/services/requests/123e4567-e89b-12d3-a456-426614174000'
  ]);
  assert.equal(calls[1].options.method, 'PUT');
  assert.equal(new Headers(calls[1].options.headers).get('X-CSRF-Token'), 'csrf-service-edit');
  assert.deepEqual(JSON.parse(calls[1].options.body), details);
});
