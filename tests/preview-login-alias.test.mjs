import test from 'node:test';
import assert from 'node:assert/strict';
import { onRequest as login } from '../functions/login.js';
import { onRequest as workspace } from '../functions/workspace/[[path]].js';

test('login and workspace aliases use the active Studio namespace', async () => {
  for (const [handler, path, target] of [[login, '/login', '/studio/login'], [workspace, '/workspace/login', '/studio/login'], [workspace, '/workspace/api/me', '/studio/api/me']]) {
    let seen; const response=await handler({request:new Request('https://branch.qabs-portal-preview.pages.dev'+path),env:{STUDIO_API:{fetch:async r=>{seen=r;return new Response('ok')}}}});
    assert.equal(response.status,200); assert.equal(new URL(seen.url).pathname,target);
  }
});
test('rewrites retain canonical origin and reject foreign origin', async () => {
  let seen; const env={STUDIO_API:{fetch:async r=>{seen=r;return new Response('ok')}}};
  const url='https://branch.qabs-portal-preview.pages.dev/workspace/api/test';
  const good=await workspace({request:new Request(url,{method:'POST',headers:{origin:'https://branch.qabs-portal-preview.pages.dev'},body:'example'}),env});
  assert.equal(good.status,200);assert.equal(seen.headers.get('origin'),'https://preview.qabs1.store');assert.equal(await seen.text(),'example');
  seen=null;const bad=await workspace({request:new Request(url,{method:'POST',headers:{origin:'https://evil.invalid'},body:'example'}),env});
  assert.equal(bad.status,403);assert.equal(seen,null);
});
