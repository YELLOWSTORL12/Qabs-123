import test from 'node:test';
import assert from 'node:assert/strict';
import { checks, smoke } from '../scripts/preview-smoke.mjs';

const response = (status, type) => ({ status, headers: new Headers({ 'content-type': type }) });
test('checks only safe GETs without credentials or redirects', async () => {
  const calls = [];
  const result = await smoke('https://preview.example', async (url, options) => {
    calls.push({ url: url.href, options });
    const check = checks.find(x => x.path === url.pathname);
    return response(check.status, `${check.contentType}; charset=utf-8`);
  });
  assert.equal(result.length, 7);
  assert.ok(result.every(x => x.ok));
  assert.ok(calls.every(c => c.options.method === 'GET' && c.options.redirect === 'manual' && !('body' in c.options) && !('credentials' in c.options)));
});
test('rejects insecure or malformed origins before sending requests', async () => {
  let calls = 0;
  for (const base of ['http://example.com', 'https://name:pass@example.com', 'https://example.com/path', 'https://example.com/?x=1']) {
    await assert.rejects(smoke(base, async () => { calls++; }));
  }
  assert.equal(calls, 0);
});
test('detects SPA fallback, incorrect status, redirects and network errors', async () => {
  const results = await smoke('https://preview.example', async url => {
    if (url.pathname === '/') return response(302, 'text/html');
    if (url.pathname === '/studio/api/config') return response(200, 'text/html');
    if (url.pathname === '/studio/api/me') return response(200, 'application/json');
    throw new Error('offline');
  });
  assert.ok(results.every(x => !x.ok));
  assert.equal(results.find(r => r.path === '/health').status, null);
  assert.equal(results.find(r => r.path === '/studio/api/config').ok, false);
});
