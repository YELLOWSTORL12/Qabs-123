import test from 'node:test';
import assert from 'node:assert/strict';
import { onRequest as login } from '../functions/login.js';
import { onRequest as workspace } from '../functions/workspace/[[path]].js';
const hostname = 'https://36f14aaf.qabs-portal-preview.pages.dev';
function mockBinding() {
  const seen = [];
  return { seen, env: { STUDIO_API: { fetch: async req => {
    seen.push({ path: new URL(req.url).pathname, search: new URL(req.url).search,
      origin: req.headers.get('Origin'), method: req.method, body: req.method === 'POST' ? await req.text() : '' });
    return Response.json({ ok: true });
  } } } };
}
test('login and workspace aliases use the Studio namespace and preserve the query', async () => {
  for (const [handler, path, expected] of [[login, '/login?next=workspace', '/studio/login'], [workspace, '/workspace', '/studio'], [workspace, '/workspace/api/me', '/studio/api/me'], [workspace, '/workspace/app.js', '/studio/app.js']]) {
    const mock = mockBinding();
    const response = await handler({request: new Request(hostname + path), env: mock.env});
    assert.equal(response.status, 200);
    assert.equal(mock.seen[0].path, expected);
    assert.equal(mock.seen[0].search, new URL(hostname + path).search);
  }
});
test('rewritten POST retains normalized origin and body', async () => {
  const mock = mockBinding();
  const request = new Request(hostname + '/workspace/api/auth/login', {method:'POST',headers:{Origin:hostname,'Content-Type':'application/json'},body:'{"example":true}'});
  assert.equal((await workspace({request, env: mock.env})).status, 200);
  assert.deepEqual(mock.seen[0], {path:'/studio/api/auth/login',search:'',origin:'https://preview.qabs1.store',method:'POST',body:'{"example":true}'});
});
test('cross-origin writes are denied before forwarding', async () => {
  const mock = mockBinding();
  const request = new Request(hostname + '/workspace/api/auth/login', {method:'POST',headers:{Origin:'https://attacker.example'},body:'{}'});
  assert.equal((await workspace({request,env:mock.env})).status, 403);
  assert.equal(mock.seen.length,0);
});
test('prefix lookalikes do not forward', async () => {
  const mock = mockBinding();
  const request = new Request(hostname + '/workspace-evil/api/me');
  assert.equal((await workspace({request,env:mock.env})).status, 404);
  assert.equal(mock.seen.length,0);
});
