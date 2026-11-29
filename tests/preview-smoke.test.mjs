import test from 'node:test';
import assert from 'node:assert/strict';
import { checks, smoke, smokeWithRetry } from '../scripts/preview-smoke.mjs';

const response = (status, type, payload = {}) => ({ status, headers: new Headers({ 'content-type': type }), json: async () => payload });
const findCheck = url => checks.find(item => item.path === `${url.pathname}${url.search}`) || checks.find(item => item.path === url.pathname);
test('checks only safe GETs without credentials or redirects', async () => {
  const calls = [];
  const result = await smoke('https://preview.example', async (url, options) => {
    calls.push({ url: url.href, options });
    const check = findCheck(url);
    const payload = check.path === '/health'
      ? { status: 'ok', environment: 'preview', api: 'ok', payments: false, emailDisabled: true }
      : check.path === '/studio/api/config' ? { stage: 'isolated-preview', payments: false, emailVerification: false, passwordRecovery: false, emailCodeLogin: false }
        : ['/templates/catalog', '/studio/templates/catalog'].includes(check.path) ? { templates: [{ key: 'qabs-fashion' }], published: false, payments: false } : {};
    return response(check.status, `${check.contentType}; charset=utf-8`, payload);
  });
  assert.equal(result.length, checks.length);
  assert.ok(result.every(x => x.ok));
  assert.ok(calls.every(c => c.options.method === 'GET' && c.options.redirect === 'manual' && !('body' in c.options) && !('credentials' in c.options)));
});
test('retries transient Preview deployment windows before reporting failure', async () => {
  let calls = 0;
  const result = await smokeWithRetry('https://preview.example', async url => {
    const attempt = Math.floor(calls / checks.length);
    calls += 1;
    const check = findCheck(url);
    const status = attempt === 0 ? 503 : check.status;
    const payload = check.path === '/health'
      ? { status: 'ok', environment: 'preview', api: 'ok', payments: false, emailDisabled: true }
      : check.path === '/studio/api/config' ? { stage: 'isolated-preview', payments: false, emailVerification: false, passwordRecovery: false, emailCodeLogin: false }
        : ['/templates/catalog', '/studio/templates/catalog'].includes(check.path) ? { templates: [{ key: 'qabs-fashion' }], published: false, payments: false } : {};
    return response(status, `${check.contentType}; charset=utf-8`, payload);
  }, { attempts: 2, intervalMs: 0 });
  assert.ok(result.every(item => item.ok));
  assert.equal(calls, checks.length * 2);
});
test('rejects a production or payment-enabled API config even when it returns HTTP 200', async () => {
  const result = await smoke('https://preview.example', async url => {
    const check = findCheck(url);
    if (check.path === '/health') return response(200, 'application/json', { status: 'ok', environment: 'preview', api: 'ok', payments: false, emailDisabled: true });
    if (check.path === '/studio/api/config') return response(200, 'application/json', { stage: 'production-limited', payments: false });
    return response(check.status, check.contentType, {});
  });
  assert.equal(result.find(item => item.path === '/studio/api/config').ok, false);
});

test('rejects Preview when any outbound email capability is enabled', async () => {
  const result = await smoke('https://preview.example', async url => {
    const check = findCheck(url);
    if (check.path === '/health') {
      return response(200, 'application/json', { status: 'ok', environment: 'preview', api: 'ok', payments: false, emailDisabled: false });
    }
    if (check.path === '/studio/api/config') {
      return response(200, 'application/json', { stage: 'isolated-preview', payments: false, emailVerification: true, passwordRecovery: false, emailCodeLogin: true });
    }
    return response(check.status, check.contentType, {});
  });
  assert.equal(result.find(item => item.path === '/health').ok, false);
  assert.equal(result.find(item => item.path === '/studio/api/config').ok, false);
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
  assert.equal(results.find(result => result.path === '/studio/api/workspace-stores').status, null);
});
