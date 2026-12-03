import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { onRequest as login } from '../functions/login.js';
import { onRequest as workspace } from '../functions/workspace/[[path]].js';
const hostname = 'https://example.qabs-portal-preview.pages.dev';
function mockBinding() {
  const seen = [];
  return { seen, env: { STUDIO_API: { fetch: async req => {
    seen.push({ path: new URL(req.url).pathname, search: new URL(req.url).search,
      origin: req.headers.get('Origin'), method: req.method, body: req.method === 'POST' ? await req.text() : '' });
    return Response.json({ ok: true });
  } } } };
}
test('login and workspace shell GET/HEAD pass to Pages assets, not the API worker', async () => {
  for (const [handler,path] of [[login,'/login?next=workspace'],[workspace,'/workspace'],[workspace,'/workspace/']]) {
    for (const method of ['GET','HEAD']) {
      const mock=mockBinding(); let calls=0;
      const result=await handler({request:new Request(hostname+path,{method}),env:mock.env,next:async()=>{calls++;return new Response('shell',{status:200,headers:{'content-type':'text/html'}})}});
      assert.equal(result.status,200); assert.equal(calls,1); assert.equal(mock.seen.length,0);
    }
  }
});
test('shell routes reject writes without forwarding or serving the SPA', async () => {
  for (const [handler,path] of [[login,'/login'],[workspace,'/workspace'],[workspace,'/workspace/']]) {
    const mock=mockBinding(); let calls=0;
    const result=await handler({request:new Request(hostname+path,{method:'POST'}),env:mock.env,next:async()=>{calls++;return new Response()}});
    assert.equal(result.status,405); assert.equal(result.headers.get('allow'),'GET, HEAD'); assert.equal(calls,0); assert.equal(mock.seen.length,0);
  }
});
test('workspace aliases use Studio namespace and preserve query', async () => {
  for (const [path,expected] of [['/workspace/api/me?x=1','/studio/api/me'],['/workspace/app.js','/studio/app.js']]) {
    const mock=mockBinding(); const response=await workspace({request:new Request(hostname+path),env:mock.env});
    assert.equal(response.status,200); assert.equal(mock.seen[0].path,expected); assert.equal(mock.seen[0].search,new URL(hostname+path).search);
  }
});
test('rewritten POST retains normalized origin and body', async () => {
  const mock=mockBinding(); const request=new Request(hostname+'/workspace/api/auth/login',{method:'POST',headers:{Origin:hostname,'Content-Type':'application/json'},body:'{"example":true}'});
  assert.equal((await workspace({request,env:mock.env})).status,200);
  assert.deepEqual(mock.seen[0],{path:'/studio/api/auth/login',search:'',origin:'https://preview.qabs1.store',method:'POST',body:'{"example":true}'});
});
test('cross-origin writes are denied before forwarding', async () => {
  const mock=mockBinding(); const request=new Request(hostname+'/workspace/api/auth/login',{method:'POST',headers:{Origin:'https://attacker.example'},body:'{}'});
  assert.equal((await workspace({request,env:mock.env})).status,403); assert.equal(mock.seen.length,0);
});
test('prefix lookalikes do not forward', async () => {
  const mock=mockBinding(); assert.equal((await workspace({request:new Request(hostname+'/workspace-evil/api/me'),env:mock.env})).status,404); assert.equal(mock.seen.length,0);
});
test('SPA maps direct workspace URL to the authenticated workspace gate', async () => {
  const app=await readFile(new URL('../src/App.tsx',import.meta.url),'utf8');
  assert.match(app,/if \(path === '\/workspace'\) \{\s*setMode\('portal'\)/);
  assert.match(app,/mode !== 'landing' && !isAuthenticated/);
});
