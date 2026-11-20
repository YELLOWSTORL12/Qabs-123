import assert from 'node:assert/strict';
import test from 'node:test';
import { mapCommerceRequest, routeCommerce } from '../../source/staging/commerce-path-adapter.mjs';

const origin = 'https://staging.example.test';
test('maps the exact prefix, trailing slash and query without changing origin', () => {
  for (const [input, expected] of [['/recovered-commerce', '/'], ['/recovered-commerce/', '/'], ['/recovered-commerce/health?probe=1', '/health?probe=1']]) {
    const result = mapCommerceRequest(new Request(origin + input));
    assert.equal(result.url, origin + expected);
  }
});
test('rejects mismatched prefixes and encoded or repeated path separators', () => {
  for (const path of ['/recovered-commerce-other', '/health', '/recovered-commerce//evil', '/recovered-commerce/%2Fevil', '/recovered-commerce/%5Cevil']) {
    assert.equal(mapCommerceRequest(new Request(origin + path)), null);
  }
});
test('preserves method, query, headers and body while dispatching', async () => {
  let seen;
  const worker = { async fetch(req) { seen = { method: req.method, url: req.url, header: req.headers.get('x-test'), body: await req.text() }; return new Response('ok'); } };
  const request = new Request(origin + '/recovered-commerce/api/demo?x=1', { method: 'POST', headers: { 'x-test': 'synthetic' }, body: 'fixture' });
  assert.equal((await routeCommerce(worker, request, {}, {})).status, 200);
  assert.deepEqual(seen, { method: 'POST', url: origin + '/api/demo?x=1', header: 'synthetic', body: 'fixture' });
});
test('maps internal relative and same-origin redirects but preserves external redirects', async () => {
  for (const [location, expected] of [['/login?portal=commerce', '/recovered-commerce/login?portal=commerce'], ['next?x=1', '/recovered-commerce/next?x=1'], [origin + '/login#step', '/recovered-commerce/login#step'], ['/recovered-commerce/login', '/recovered-commerce/login'], ['https://example.org/path', 'https://example.org/path']]) {
    const worker = { async fetch() { return new Response(null, { status: 302, headers: { location } }); } };
    const response = await routeCommerce(worker, new Request(origin + '/recovered-commerce/'), {}, {});
    assert.equal(response.headers.get('location'), expected);
  }
});
test('does not invoke the worker for an unmatched prefix', async () => {
  const worker = { fetch() { throw Error('unexpected invocation'); } };
  assert.equal((await routeCommerce(worker, new Request(origin + '/other'), {}, {})).status, 404);
});
