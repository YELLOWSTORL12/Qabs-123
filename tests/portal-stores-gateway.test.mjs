import test from 'node:test';
import assert from 'node:assert/strict';
import portalWorker from '../infrastructure/cloudflare/workers/qabs-123-preview-c31cc600/worker.js';
import { workspaceGateway } from '../infrastructure/cloudflare/workers/qabs-stores/workspace-gateway.mjs';

function storesEnv(calls) {
  return {
    STORES: {
      async fetch(request) {
        const url = new URL(request.url);
        calls.push({ path: url.pathname, method: request.method });
        if (url.pathname.endsWith('/app.js')) {
          return new Response('window.__studioLoaded = true;', { headers: { 'content-type': 'text/javascript; charset=utf-8' } });
        }
        return Response.json({ service: 'stores', path: url.pathname });
      }
    },
    DIRECT_API: { async fetch() { throw new Error('Studio must pass through the stores gateway'); } },
    API: { async fetch() { return Response.json({ service: 'api' }); } }
  };
}

test('Studio document, scripts and APIs pass through the existing stores workspace gateway', async () => {
  const calls = [];
  const env = storesEnv(calls);

  const page = await portalWorker.fetch(new Request('https://portal.qabs1.store/studio'), env);
  assert.equal((await page.json()).path, '/workspace');

  const script = await portalWorker.fetch(new Request('https://portal.qabs1.store/studio/app.js'), env);
  const source = await script.text();
  assert.ok(source.includes('window.__studioLoaded = true;'));
  assert.match(source, /studio-priority-v2/);

  const api = await portalWorker.fetch(new Request('https://portal.qabs1.store/studio/api/me'), env);
  assert.equal((await api.json()).path, '/studio/api/me');

  assert.deepEqual(calls.map(x => x.path), ['/workspace', '/studio/app.js', '/studio/api/me']);
});

test('stores-v2 pages and their API requests are routed to the same commerce worker', async () => {
  const calls = [];
  const env = storesEnv(calls);

  const page = await portalWorker.fetch(new Request('https://portal.qabs1.store/stores-v2/my-stores'), env);
  assert.equal((await page.json()).path, '/stores-v2/my-stores');

  const api = await portalWorker.fetch(new Request('https://portal.qabs1.store/api/stores', {
    headers: { referer: 'https://portal.qabs1.store/stores-v2/my-stores' }
  }), env);
  assert.equal((await api.json()).service, 'stores');

  assert.deepEqual(calls.map(x => x.path), ['/stores-v2/my-stores', '/api/stores']);
});

test('workspace gateway renders the live stores list instead of the demo storefront preview', async () => {
  const response = await workspaceGateway(new Request('https://portal.qabs1.store/stores-v2/my-stores'), {
    STUDIO: { async fetch() { return Response.json({ ok: true }); } }
  });
  assert.equal(response.status, 200);
  const html = await response.text();
  assert.ok(html.includes('/stores-v2/app.mjs'));
  assert.match(html, /إدارة المتاجر/);
  assert.equal(html.includes('demo.qabs1.store'), false);
  const app = await workspaceGateway(new Request('https://portal.qabs1.store/stores-v2/app.mjs'), {
    STUDIO: { async fetch() { return Response.json({ ok: true }); } }
  });
  assert.match(await app.text(), /متاجري/);
});

test('workspace gateway delegates Studio session checks to the canonical Studio worker', async () => {
  const calls = [];
  const response = await workspaceGateway(new Request('https://portal.qabs1.store/studio', {
    headers: { cookie: '__Host-qdp_session=studio; qs_session=linked-commerce' }
  }), {
    STUDIO: { async fetch(request) {
      calls.push(new URL(request.url).pathname);
      return new Response('<html><body><script src="/workspace/app.js"></script></body></html>', {
        headers: { 'content-type': 'text/html; charset=utf-8' }
      });
    } }
  });
  assert.equal(response.status, 200);
  assert.deepEqual(calls, ['/studio']);
  assert.match(await response.text(), /X-Qabs-Workspace|workspace/);
});


test('workspace session check uses the Studio API alias and redirects unauthenticated users', async () => {
  const calls = [];
  const response = await workspaceGateway(new Request('https://portal.qabs1.store/workspace', {
    headers: { cookie: 'qs_session=linked-commerce' }
  }), {
    STUDIO: { async fetch(request) {
      const path = new URL(request.url).pathname;
      calls.push(path);
      if (path === '/studio/api/me') return Response.json({ error: 'authentication_required' }, { status: 401 });
      return Response.json({ ok: true });
    } }
  });
  assert.equal(response.status, 302);
  assert.equal(response.headers.get('location'), '/login?portal=workspace');
  assert.deepEqual(calls, ['/studio/api/me']);
});

test('workspace session check forwards the page only after a valid session response', async () => {
  const calls = [];
  const response = await workspaceGateway(new Request('https://portal.qabs1.store/workspace', {
    headers: { cookie: 'qs_session=linked-commerce' }
  }), {
    STUDIO: { async fetch(request) {
      const path = new URL(request.url).pathname;
      calls.push(path);
      if (path === '/studio/api/me') return Response.json({ user: { id: 'test-user' } });
      return new Response('<html>workspace</html>', { headers: { 'content-type': 'text/html; charset=utf-8' } });
    } }
  });
  assert.equal(response.status, 200);
  assert.deepEqual(calls, ['/studio/api/me', '/studio']);
  assert.match(await response.text(), /workspace/);
});

test('linked commerce session refreshes the embedded store workspace without a second login', async () => {
  const response = await workspaceGateway(new Request('https://portal.qabs1.store/workspace/app.js', {
    headers: { cookie: '__Host-qdp_session=studio; qs_session=linked-commerce' }
  }), {
    STUDIO: { async fetch() {
      return new Response('window.studioBundleLoaded = true;', {
        headers: { 'content-type': 'text/javascript; charset=utf-8' }
      });
    } }
  });
  const script = await response.text();
  assert.match(script, /qabs-identity-ready/);
  assert.match(script, /merchantWorkspace iframe/);
});


test('Studio landing accepts the dedicated QDP session without requiring a commerce session', async () => {
  const calls = [];
  const response = await workspaceGateway(new Request('https://portal.qabs1.store/studio', {
    headers: { cookie: '__Host-qdp_session=studio-only' }
  }), {
    STUDIO: { async fetch(request) {
      calls.push(new URL(request.url).pathname);
      return new Response('<html><body>Studio home</body></html>', {
        headers: { 'content-type': 'text/html; charset=utf-8' }
      });
    } }
  });
  assert.equal(response.status, 200);
  assert.deepEqual(calls, ['/studio']);
  assert.match(await response.text(), /Studio home/);
});


test('gateway preserves method, origin, cookie and body when forwarding Studio mutations', async () => {
  let seen;
  const response = await workspaceGateway(new Request('https://portal.qabs1.store/studio/api/auth/login', {
    method: 'POST', headers: {'content-type': 'application/json', origin: 'https://portal.qabs1.store', cookie: 'synthetic=1'}, body: '{"email":"synthetic@example.invalid"}'
  }), { STUDIO: { async fetch(request) {
    seen = { path: new URL(request.url).pathname, method: request.method, origin: request.headers.get('origin'), cookie: request.headers.get('cookie'), body: await request.text() };
    return Response.json({ error: 'authentication_required' }, { status: 401 });
  } } });
  assert.equal(response.status, 401);
  assert.deepEqual(seen, {path:'/studio/api/auth/login', method:'POST', origin:'https://portal.qabs1.store', cookie:'synthetic=1', body:'{"email":"synthetic@example.invalid"}'});
});

test('gateway keeps protected workspace unavailable on failed session verification', async () => {
  const paths=[];
  const response=await workspaceGateway(new Request('https://portal.qabs1.store/workspace'), { STUDIO: { async fetch(req) { paths.push(new URL(req.url).pathname); return new Response('upstream error', {status: 500}); } } });
  assert.equal(response.status, 503);
  assert.deepEqual(paths, ['/studio/api/me']);
});

test('gateway maps workspace API aliases to the Studio API without changing requests', async () => {
  let seen;
  const response=await workspaceGateway(new Request('https://portal.qabs1.store/workspace/api/store-drafts', {method:'POST',headers:{'content-type':'application/json','x-csrf-token':'synthetic'},body:'{"name":"example"}'}), { STUDIO: { async fetch(req) { seen={path:new URL(req.url).pathname,method:req.method,csrf:req.headers.get('x-csrf-token'),body:await req.text()};return Response.json({error:'authentication_required'}, {status:401}); } } });
  assert.equal(response.status,401);
  assert.deepEqual(seen,{path:'/studio/api/store-drafts',method:'POST',csrf:'synthetic',body:'{"name":"example"}'});
});


test('formation routes retain the existing workspace path and service binding', async () => {
  let seen;
  const response=await workspaceGateway(new Request('https://portal.qabs1.store/studio/formation/details'), { STUDIO:{async fetch(){throw new Error('wrong service');}}, FORMATION:{async fetch(req){seen=new URL(req.url).pathname;return Response.json({ok:true});}} });
  assert.equal(response.status,200);
  assert.equal(seen,'/workspace/formation/details');
});

test('guest login routes through the portal and stores gateway to the Studio login', async () => {
  const calls=[];
  const gatewayEnv={STUDIO:{async fetch(req){const path=new URL(req.url).pathname;calls.push(path);if(path==='/studio/api/me')return Response.json({error:'authentication_required'},{status:401});if(path==='/studio/login')return Response.json({page:'login'});return Response.json({error:'not_found'},{status:404});}}};
  const env={STORES:{fetch:req=>workspaceGateway(req,gatewayEnv)}};
  const first=await portalWorker.fetch(new Request('https://portal.qabs1.store/login'),env);
  assert.equal(first.status,302);
  assert.equal(first.headers.get('location'),'/login?portal=workspace');
  const next=await portalWorker.fetch(new Request('https://portal.qabs1.store/login?portal=workspace'),env);
  assert.equal(next.status,200);
  assert.deepEqual(await next.json(),{page:'login'});
  assert.deepEqual(calls,['/studio/api/me','/studio/login']);
});
