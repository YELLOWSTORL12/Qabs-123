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
  assert.equal(calls[0].url, '/studio/api/me');
  assert.equal(calls[0].options.credentials, 'same-origin');
});

test('allows preview authentication and CSRF-protected mutations on the approved host', async () => {
  const calls = [];
  const api = createStudioApi({
    locationLike: { hostname: 'preview.qabs1.store' },
    fetchImpl: async (url, options) => {
      calls.push({ url, options });
      if (url.endsWith('/me')) return json(200, { id: 'preview-user', email: 'preview@example.test', csrfToken: 'preview-csrf' });
      return json(200, { ok: true });
    }
  });
  await api.login({ email: 'preview@example.test', password: 'test-password' });
  await api.register({ email: 'new@example.test', password: 'test-password' });
  await api.createStoreDraft({ name: 'preview draft' });
  assert.deepEqual(calls.map(call => call.url), [
    '/studio/api/auth/login',
    '/studio/api/auth/register',
    '/studio/api/me',
    '/studio/api/store-drafts'
  ]);
  assert.equal(new Headers(calls[3].options.headers).get('X-CSRF-Token'), 'preview-csrf');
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

test('workspace store operations use same-origin sessions and CSRF', async () => {
  const calls = [];
  const api = createStudioApi({ fetchImpl: async (url, options) => {
    calls.push({ url, options });
    return json(200, url.endsWith('/me') ? { csrf: 'csrf-store-test' } : { ok: true });
  }});
  await api.projectCatalog();
  await api.createProjectWorkspace({ name: 'Space', display_name: 'Owner' });
  await api.createWorkspaceStore({ workspace_id: 'w', attempt_id: 'a', name: 'Draft', template_key: 'template', store_setup: {} });
  await api.getWorkspaceStore('store/escape');
  await api.updateWorkspaceStoreSetup('store/escape', { revision: 1, project_revision: 1, store_setup: {} });
  assert.deepEqual(calls.map(c => c.url), ['/studio/api/project-catalog','/studio/api/me','/studio/api/project-workspaces','/studio/api/workspace-stores','/studio/api/workspace-stores/store%2Fescape','/studio/api/workspace-stores/store%2Fescape/setup']);
  for (const call of calls.filter(c => ['POST','PUT'].includes(c.options.method))) {
    assert.equal(new Headers(call.options.headers).get('X-CSRF-Token'), 'csrf-store-test');
    assert.equal(call.options.credentials, 'same-origin');
  }
  assert.equal(JSON.parse(calls[3].options.body).attempt_id, 'a');
});

test('workspace store writes fail closed if session bootstrap fails', async () => {
  const calls = [];
  const api = createStudioApi({fetchImpl: async url => { calls.push(url); return json(401, {error:'authentication_required'}); }});
  await assert.rejects(api.createWorkspaceStore({name:'blocked'}), e => e instanceof StudioApiError && e.status === 401);
  assert.deepEqual(calls, ['/studio/api/me']);
});

test('service requests use server sessions, CSRF and explicit submission', async () => {
  const calls=[];
  const api=createStudioApi({fetchImpl:async(url,options)=>{calls.push({url,options});return json(200,url.endsWith('/me')?{csrf:'csrf-services-test'}:{ok:true});}});
  await api.listServiceRequests(2);
  await api.createServiceRequest({service:'formation',attempt_id:'test-id',title:'Test',payload:{}});
  await api.getServiceRequest('id/encoded');
  await api.submitServiceRequest('id/encoded',3);
  assert.deepEqual(calls.map(c=>c.url),['/studio/api/services/requests?page=2','/studio/api/me','/studio/api/services/requests','/studio/api/services/requests/id%2Fencoded','/studio/api/services/requests/id%2Fencoded/submit']);
  assert.deepEqual(JSON.parse(calls[4].options.body),{revision:3,confirm:true});
  for(const c of calls.filter(c=>c.options.method==='POST'))assert.equal(new Headers(c.options.headers).get('X-CSRF-Token'),'csrf-services-test');
});

test('service request edits carry a revision and CSRF', async () => {
  const calls=[];const api=createStudioApi({fetchImpl:async(url,options)=>{calls.push({url,options});return json(200,url.endsWith('/me')?{csrf:'token'}:{ok:true});}});
  await api.updateServiceRequest('request-id',{revision:4,title:'Updated',payload:{activity:'Services'}});
  assert.equal(calls[1].url,'/studio/api/services/requests/request-id');assert.equal(calls[1].options.method,'PUT');
  assert.equal(new Headers(calls[1].options.headers).get('X-CSRF-Token'),'token');
  assert.equal(JSON.parse(calls[1].options.body).revision,4);
});

test('execution queue uses explicit backend access and revisioned CSRF-protected transitions', async () => {
  const calls = [];
  const api = createStudioApi({ fetchImpl: async (url, options) => {
    calls.push({url, options});
    if (url.endsWith('/me')) return json(200, {csrfToken:'csrf-staff'});
    return json(200, {requests:[], saved:true});
  }});
  await api.listServiceExecution(2);
  await api.transitionServiceRequest('request/unsafe', {revision: 7, status:'needs_information', reason:'More details required'});
  assert.deepEqual(calls.map(x=>x.url), ['/studio/api/services/execution?page=2','/studio/api/me','/studio/api/services/requests/request%2Funsafe/status']);
  assert.equal(calls[2].options.method, 'POST');
  assert.equal(new Headers(calls[2].options.headers).get('X-CSRF-Token'), 'csrf-staff');
  assert.deepEqual(JSON.parse(calls[2].options.body), {revision:7,status:'needs_information',reason:'More details required'});
});

test('execution queue surfaces backend denial without inventing role access', async () => {
  const api = createStudioApi({ fetchImpl: async () => json(403,{error:'execution_permission_required'}) });
  await assert.rejects(api.listServiceExecution(), e=>e instanceof StudioApiError && e.status===403);
});

test('service quote issuance and acceptance require CSRF and explicit revision', async () => {
 const calls=[];const api=createStudioApi({fetchImpl:async(url,options)=>{calls.push({url,options});return json(200,url.endsWith('/me')?{csrf:'token'}:{saved:true});}});
 await api.issueServiceQuote('req/1',{revision:3,amount_cents:1250,currency:'USD',scope:'Scope',external_fees:'Separate',schedule:'Later'});
 await api.acceptServiceQuote('req/1',4);
 assert.deepEqual(calls.map(c=>c.url),['/studio/api/me','/studio/api/services/requests/req%2F1/quote','/studio/api/services/requests/req%2F1/accept-quote']);
 assert.equal(new Headers(calls[1].options.headers).get('X-CSRF-Token'),'token');
 assert.equal(new Headers(calls[2].options.headers).get('X-CSRF-Token'),'token');
 assert.deepEqual(JSON.parse(calls[2].options.body),{revision:4,confirm:true});
});

test('service delivery and response use CSRF with explicit revision and consent', async () => {
 const calls=[];const api=createStudioApi({fetchImpl:async(url,options)=>{calls.push({url,options});return json(200,url.endsWith('/me')?{csrf:'token'}:{saved:true});}});
 await api.deliverServiceRequest('id/1',5,'Delivered items');await api.requestServiceRevision('id/1',6,'Change the layout');await api.acceptServiceDelivery('id/1',7);
 assert.deepEqual(calls.map(c=>c.url),['/studio/api/me','/studio/api/services/requests/id%2F1/delivery','/studio/api/services/requests/id%2F1/revision','/studio/api/services/requests/id%2F1/accept']);
 for(const c of calls.slice(1))assert.equal(new Headers(c.options.headers).get('X-CSRF-Token'),'token');
 assert.deepEqual(JSON.parse(calls[1].options.body),{revision:5,delivery:'Delivered items'});
 assert.deepEqual(JSON.parse(calls[2].options.body),{revision:6,reason:'Change the layout'});
 assert.deepEqual(JSON.parse(calls[3].options.body),{revision:7,confirm:true});
});

test('service messaging uses same-origin credentials and CSRF', async () => {
 const calls=[];const api=createStudioApi({fetchImpl:async(url,options)=>{calls.push({url,options});return json(200,url.endsWith('/me')?{csrf:'msg-csrf'}:{saved:true});}});
 await api.sendServiceMessage('request/id',{body:'Please clarify',visibility:'client',kind:'message'});
 assert.deepEqual(calls.map(c=>c.url),['/studio/api/me','/studio/api/services/requests/request%2Fid/messages']);
 assert.equal(calls[1].options.credentials,'same-origin');assert.equal(new Headers(calls[1].options.headers).get('X-CSRF-Token'),'msg-csrf');
 assert.deepEqual(JSON.parse(calls[1].options.body),{body:'Please clarify',visibility:'client',kind:'message'});
});

test('service messaging fails closed without a session', async () => {
 const calls=[];const api=createStudioApi({fetchImpl:async(url)=>{calls.push(url);return json(401,{error:'authentication_required'});}});
 await assert.rejects(api.sendServiceMessage('id',{body:'not sent',visibility:'client',kind:'message'}),e=>e.status===401);
 assert.deepEqual(calls,['/studio/api/me']);
});

test('store association uses same-origin credentials, CSRF, and explicit confirmation', async () => {
 const calls=[];const api=createStudioApi({fetchImpl:async(url,options)=>{calls.push({url,options});return json(200,url.endsWith('/me')?{csrf:'link-token'}:{saved:true});}});
 await api.storeWorkspaceLinks();await api.changeStoreWorkspaceLink('project/id','link',{store_id:'store-id',project_revision:3,link_revision:0,confirm:true});
 assert.deepEqual(calls.map(c=>c.url),['/studio/api/store-workspace','/studio/api/me','/studio/api/store-workspace/project%2Fid/link']);
 assert.equal(calls[2].options.credentials,'same-origin');assert.equal(new Headers(calls[2].options.headers).get('X-CSRF-Token'),'link-token');
 assert.deepEqual(JSON.parse(calls[2].options.body),{store_id:'store-id',project_revision:3,link_revision:0,confirm:true});
 assert.throws(()=>api.changeStoreWorkspaceLink('project','other',{}),/invalid_link_action/);
});
