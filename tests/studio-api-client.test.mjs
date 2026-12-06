import test from 'node:test';
import assert from 'node:assert/strict';
import { createStudioApi, StudioApiError, mapServerRole } from '../src/services/studioApi.mjs';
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
    return url.endsWith('/me') ? json(200,{csrfToken:'csrf-test-only'}) : json(201,{ok:true});
  }});
  await api.createStoreDraft({name:'Demo'});
  assert.deepEqual(calls.map(x=>x.url), ['/studio/api/me','/studio/api/store-drafts']);
  assert.equal(new Headers(calls[1].options.headers).get('X-CSRF-Token'),'csrf-test-only');
});
test('blocks mutation when CSRF bootstrap is unauthorized', async () => {
  const calls = [];
  const api = createStudioApi({ fetchImpl: async url => { calls.push(url); return json(401,{error:'authentication_required'}); } });
  await assert.rejects(api.createRequest({title:'blocked'}), e=>e instanceof StudioApiError && e.status===401);
  assert.deepEqual(calls,['/studio/api/me']);
});
test('surfaces structured API errors', async () => {
  const api = createStudioApi({ fetchImpl: async ()=>json(403,{message:'origin_rejected'}) });
  await assert.rejects(api.listRequests(),e=>e instanceof StudioApiError && e.status===403 && e.message==='origin_rejected');
});

test('login and registration do not require an existing CSRF session', async () => {
  const calls = [];
  const api = createStudioApi({ fetchImpl: async (url, options) => { calls.push({url, options}); return json(200,{ok:true}); } });
  await api.login({email:'demo@example.test',password:'not-a-real-password'});
  await api.register({email:'new@example.test',password:'not-a-real-password'});
  assert.deepEqual(calls.map(x=>x.url), ['/studio/api/auth/login','/studio/api/auth/register']);
  assert.ok(calls.every(x=>!new Headers(x.options.headers).has('X-CSRF-Token')));
});

test('registration sends profile fields and individual-business default to the server', async () => {
  const calls = [];
  const api = createStudioApi({ fetchImpl: async (url, options) => { calls.push({ url, options }); return json(201, { ok: true }); }});
  await api.register({ email: 'new@example.test', password: 'not-a-real-password', displayName: 'Test Customer', businessName: null, businessType: 'individual' });
  assert.equal(calls[0].url, '/studio/api/auth/register');
  assert.deepEqual(JSON.parse(calls[0].options.body), { email: 'new@example.test', password: 'not-a-real-password', displayName: 'Test Customer', businessName: null, businessType: 'individual' });
  assert.equal(calls[0].options.credentials, 'same-origin');
});
test('password recovery uses unauthenticated same-origin endpoints', async () => {
  const calls = [];
  const api = createStudioApi({ fetchImpl: async (url, options) => {
    calls.push({ url, options });
    return json(200, url.endsWith('/password/forgot') ? { accepted: true } : { ok: true });
  }});
  const result = await api.requestPasswordReset('owner@example.test');
  assert.equal(result.accepted, true);
  await api.resetPassword({ token: 'a'.repeat(64), password: 'a-strong-test-password' });
  assert.deepEqual(calls.map(call => call.url), [
    '/studio/api/auth/password/forgot',
    '/studio/api/auth/password/reset'
  ]);
  assert.ok(calls.every(call => call.options.credentials === 'same-origin'));
  assert.ok(calls.every(call => !new Headers(call.options.headers).has('X-CSRF-Token')));
});

test('allows same-origin API calls on the primary preview host', async () => {
  let called = false;
  const api = createStudioApi({
    locationLike: { hostname: 'preview.qabs1.store' },
    fetchImpl: async () => { called = true; return json(200, { id: 'preview-user', email: 'preview@example.test' }); }
  });
  const profile = await api.me();
  assert.equal(profile.id, 'preview-user');
  assert.equal(called, true);
});

test('allows authentication and CSRF-protected mutations on the primary preview host', async () => {
  const calls = [];
  const api = createStudioApi({
    locationLike: { hostname: 'preview.qabs1.store' },
    fetchImpl: async (url) => {
      calls.push(url);
      return url.endsWith('/me') ? json(200, { csrfToken: 'csrf-preview' }) : json(200, { ok: true });
    }
  });
  await api.login({ email: 'demo@example.test', password: 'not-a-real-password' });
  await api.register({ email: 'new@example.test', password: 'not-a-real-password' });
  await api.createStoreDraft({ name: 'preview draft' });
  assert.deepEqual(calls, ['/studio/api/auth/login', '/studio/api/auth/register', '/studio/api/me', '/studio/api/store-drafts']);
});

test('allows authenticated API calls on isolated QABS Pages preview deployments', async () => {
  let called = false;
  const api = createStudioApi({
    locationLike: { hostname: '5764f1f4.qabs-portal-preview.pages.dev' },
    fetchImpl: async () => { called = true; return json(200, { id: 'preview-user', email: 'preview@example.test' }); }
  });
  const profile = await api.me();
  assert.equal(profile.id, 'preview-user');
  assert.equal(called, true);
});

test('does not allow unrelated Cloudflare Pages preview hosts', async () => {
  let called = false;
  const api = createStudioApi({
    locationLike: { hostname: '5764f1f4.some-other-project.pages.dev' },
    fetchImpl: async () => { called = true; return json(200, { ok: true }); }
  });
  await assert.rejects(api.me(), error => error.message.includes('approved same-origin'));
  assert.equal(called, false);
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
    if (url.endsWith('/me')) { meCount++; return json(200, { csrf: 'csrf-test' }); }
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
    if (url.endsWith('/auth/login')) return json(200, { ok: true });
    if (url.endsWith('/me')) return json(200, { id: 'user-123', email: 'owner@example.test', role: 'client', csrf: 'csrf-after-login' });
    return json(200, { ok: true });
  }});
  await api.login({ email: 'owner@example.test', password: 'not-a-real-password' });
  const profile = await api.me();
  assert.equal(profile.id, 'user-123');
  assert.equal(profile.email, 'owner@example.test');
  assert.deepEqual(calls.map(call => call.url), ['/studio/api/auth/login', '/studio/api/me']);
  assert.ok(calls.every(call => call.options.credentials === 'same-origin'));
  assert.ok(calls.every(call => !new Headers(call.options.headers).has('Authorization')));
});

test('exposes non-store formation and service workflows through the same-origin API', async () => {
  const calls = [];
  const api = createStudioApi({ fetchImpl: async (url, options) => {
    calls.push({ url, options });
    if (url.endsWith('/me')) return json(200, { csrfToken: 'csrf-services' });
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
    '/studio/api/me',
    '/studio/api/formation-selections',
    '/studio/api/admin/requests',
    '/studio/api/requests/123e4567-e89b-12d3-a456-426614174001/status'
  ]);
  for (const call of calls.filter(call => !call.url.endsWith('/me') && call.options.method !== 'GET')) {
    assert.equal(new Headers(call.options.headers).get('X-CSRF-Token'), 'csrf-services');
    assert.equal(call.options.credentials, 'same-origin');
  }
});

test('store draft update and submit use owner API routes with CSRF protection', async () => {
  const calls = [];
  const api = createStudioApi({ fetchImpl: async (url, options) => {
    calls.push({ url, options });
    return url.endsWith('/me') ? json(200, { csrfToken: 'csrf-store' }) : json(200, { ok: true });
  }});
  await api.updateStoreDraft('store-123', { name: 'Updated Store' });
  await api.submitStoreDraft('store-123');
  assert.deepEqual(calls.map(call => call.url), [
    '/studio/api/me',
    '/studio/api/store-drafts/store-123',
    '/studio/api/store-drafts/store-123/submit'
  ]);
  assert.equal(calls[1].options.method, 'PATCH');
  assert.equal(calls[2].options.method, 'POST');
  assert.ok(calls.slice(1).every(call => new Headers(call.options.headers).get('X-CSRF-Token') === 'csrf-store'));
});

test('admin store review client routes use CSRF-protected same-origin requests', async () => {
  const calls = [];
  const api = createStudioApi({ fetchImpl: async (url, options) => {
    calls.push({ url, options });
    return url.endsWith('/me') ? json(200, { csrfToken: 'csrf-review' }) : json(200, { ok: true });
  }});
  await api.listAdminStoreReviews();
  await api.reviewStoreDraft('store-456', { action: 'request_changes', note: 'Add missing details' });
  assert.deepEqual(calls.map(call => call.url), [
    '/studio/api/admin/store-reviews',
    '/studio/api/me',
    '/studio/api/admin/store-drafts/store-456/review'
  ]);
  assert.equal(calls[2].options.method, 'POST');
  assert.equal(new Headers(calls[2].options.headers).get('X-CSRF-Token'), 'csrf-review');
});

test('store draft creation matches the deployed Worker request and response contract', async () => {
  const calls = [];
  const api = createStudioApi({ fetchImpl: async (url, options) => {
    calls.push({ url, options });
    return url.endsWith('/me') ? json(200, { csrfToken: 'csrf-contract' }) : json(201, { id: 'store-1', status: 'draft', published: false, payments: false });
  }});
  const response = await api.createStoreDraft({
    name: '  My Store  ',
    templateKey: 'qabs-fashion',
    attemptId: '11111111-1111-4111-8111-111111111111'
  });
  const call = calls.at(-1);
  assert.equal(call.url, '/studio/api/store-drafts');
  assert.deepEqual(JSON.parse(call.options.body), {
    name: 'My Store',
    template_key: 'qabs-fashion',
    attempt_id: '11111111-1111-4111-8111-111111111111'
  });
  assert.equal(response.id, 'store-1');
  assert.equal(new Headers(call.options.headers).get('X-CSRF-Token'), 'csrf-contract');
});

test('store draft creation rejects invalid names before network access', async () => {
  let calls = 0;
  const api = createStudioApi({ fetchImpl: async () => { calls++; return json(200, {}); } });
  assert.throws(() => api.createStoreDraft({ name: ' ' }), /store_name_invalid/);
  assert.throws(() => api.createStoreDraft({ name: 'x'.repeat(101) }), /store_name_invalid/);
  assert.equal(calls, 0);
});

test('maps explicit server roles to least-privilege UI roles', async () => {
  const { mapServerRole } = await import('../src/services/studioApi.mjs');
  assert.equal(mapServerRole('owner'), 'super_admin');
  assert.equal(mapServerRole('admin'), 'admin');
  assert.equal(mapServerRole('staff'), 'staff');
  assert.equal(mapServerRole('compliance_officer'), null);
  assert.equal(mapServerRole('customer'), 'customer');
  assert.equal(mapServerRole('partner'), 'partner');
  assert.equal(mapServerRole('store_owner'), 'store_owner');
  assert.equal(mapServerRole('store_staff'), 'store_staff');
  assert.equal(mapServerRole('unexpected'), null);
  assert.equal(mapServerRole(undefined), null);
});


test('lists authenticated store drafts through the same-origin server API', async () => {
  const calls = [];
  const api = createStudioApi({ fetchImpl: async (url, options) => {
    calls.push({ url, options });
    return json(200, { stores: [] });
  }});
  const result = await api.listStoreDrafts();
  assert.deepEqual(calls.map(call => call.url), ['/studio/api/store-drafts']);
  assert.equal(calls[0].options.credentials, 'same-origin');
  assert.deepEqual(result, { stores: [] });
});


test('fails closed for missing, malformed, and case-mismatched server roles', async () => {
  const { mapServerRole } = await import('../src/services/studioApi.mjs');
  for (const role of [undefined, null, '', 'Admin', 'SUPER_ADMIN', {}, 0]) {
    assert.equal(mapServerRole(role), null, `unexpected role mapping for ${String(role)}`);
  }
});


test('storefront content reads and saves through the authenticated draft API', async () => {
  const calls = [];
  const api = createStudioApi({ fetchImpl: async (url, options) => {
    calls.push({ url, options });
    if (url.endsWith('/me')) return json(200, { csrfToken: 'csrf-content' });
    return json(200, { saved: true, revision: 2, published: false, payments: false, shipping: false });
  }});
  const draftId = '123e4567-e89b-12d3-a456-426614174000';
  await api.getStoreContent(draftId);
  const saved = await api.saveStoreContent(draftId, { revision: 1, config: { nameAr: 'متجر تجريبي' } });
  assert.equal(saved.saved, true);
  assert.equal(saved.published, false);
  assert.deepEqual(calls.map(call => call.url), [
    '/studio/api/store-content/' + draftId,
    '/studio/api/me',
    '/studio/api/store-content/' + draftId
  ]);
  assert.equal(calls[2].options.method, 'PUT');
  assert.deepEqual(JSON.parse(calls[2].options.body), { revision: 1, config: { nameAr: 'متجر تجريبي' } });
  assert.equal(new Headers(calls[2].options.headers).get('X-CSRF-Token'), 'csrf-content');
  assert.equal(calls[2].options.credentials, 'same-origin');
});

test('storefront content client rejects missing ids and invalid revisions before network access', async () => {
  let calls = 0;
  const api = createStudioApi({ fetchImpl: async () => { calls++; return json(200, {}); } });
  assert.throws(() => api.getStoreContent(''), /store_id_required/);
  assert.throws(() => api.saveStoreContent('draft-1', { revision: -1, config: {} }), /invalid_store_content_revision/);
  assert.throws(() => api.saveStoreContent('draft-1', { revision: 0, config: [] }), /invalid_store_content_config/);
  assert.equal(calls, 0);
});


test('maps the active Studio Worker client role to customer without privilege escalation', () => {
  assert.equal(mapServerRole('client'), 'customer');
  assert.equal(mapServerRole('customer'), 'customer');
  assert.equal(mapServerRole('admin'), 'admin');
  assert.equal(mapServerRole('owner'), 'super_admin');
  assert.equal(mapServerRole('staff'), 'staff');
  assert.equal(mapServerRole('partner'), 'partner');
  assert.equal(mapServerRole('store_owner'), 'store_owner');
  assert.equal(mapServerRole('store_staff'), 'store_staff');
  assert.equal(mapServerRole('support_agent'), null);
  assert.equal(mapServerRole('compliance_officer'), null);
  assert.equal(mapServerRole('unknown'), null);
});
