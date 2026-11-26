import test from 'node:test';
import assert from 'node:assert/strict';
import worker from '../infrastructure/cloudflare/workers/qabs-isolated-staging-worker-staging/entrypoint.mjs';

const env = {
  DB: {},
  DOCUMENTS_R2: {},
  QABS_STAGING_ENV: 'staging',
  QABS_STAGING_D1_UUID: 'bee3d2a1-def7-4e71-857e-3c21e42f809d',
  QABS_STAGING_D1_NAME: 'qabs-isolated-staging-db-20261110',
  QABS_STAGING_DOCUMENTS_R2_BUCKET: 'qabs-services-documents-phase2-test-20261124',
  RECOVERED_FORMATION: { fetch: async request => new Response('formation:' + new URL(request.url).pathname) },
  RECOVERED_DASHBOARD: { fetch: async request => new Response('dashboard:' + new URL(request.url).pathname) },
  RECOVERED_COMMERCE: { fetch: async request => new Response('commerce:' + new URL(request.url).pathname) }
};

test('Worker issues secure double-submit CSRF token and rejects missing or mismatched tokens', async () => {
  const origin = 'https://staging.qabs1.store';
  const issued = await worker.fetch(new Request(origin + '/studio/api/auth/csrf'), env);
  assert.equal(issued.status, 200);
  const payload = await issued.json();
  assert.match(payload.csrfToken, /^[A-Za-z0-9_-]{40,}$/);
  const setCookie = issued.headers.get('set-cookie') || '';
  assert.match(setCookie, /^__Host-qabs_csrf=/);
  assert.match(setCookie, /Path=\//);
  assert.match(setCookie, /HttpOnly/);
  assert.match(setCookie, /Secure/);
  assert.match(setCookie, /SameSite=Strict/);
  const cookie = setCookie.split(';', 1)[0];

  const missing = await worker.fetch(new Request(origin + '/studio/api/not-a-route', {
    method: 'POST', headers: { Origin: origin, Cookie: cookie }
  }), env);
  assert.equal(missing.status, 403);
  assert.deepEqual(await missing.json(), { error: 'CSRF_INVALID' });

  const mismatch = await worker.fetch(new Request(origin + '/studio/api/not-a-route', {
    method: 'POST', headers: { Origin: origin, Cookie: cookie, 'X-CSRF-Token': 'wrong-token' }
  }), env);
  assert.equal(mismatch.status, 403);
  assert.deepEqual(await mismatch.json(), { error: 'CSRF_INVALID' });

  const accepted = await worker.fetch(new Request(origin + '/studio/api/not-a-route', {
    method: 'POST', headers: { Origin: origin, Cookie: cookie, 'X-CSRF-Token': payload.csrfToken }
  }), env);
  assert.equal(accepted.status, 404);
  assert.deepEqual(await accepted.text(), 'Not Found');
});

test('single Worker delegates existing recovered Staging paths through approved service bindings', async () => {
  for (const [path, expected] of [
    ['/recovered-formation/other', 'formation:/recovered-formation/other'],
    ['/recovered-dashboard/workspace', 'dashboard:/recovered-dashboard/workspace'],
    ['/recovered-commerce/catalog', 'commerce:/recovered-commerce/catalog']
  ]) {
    const response = await worker.fetch(new Request('https://staging.qabs1.store' + path), env);
    assert.equal(response.status, 200);
    assert.equal(await response.text(), expected);
  }
});


test('Staging homepage is served by the Worker pageShell and lists only non-store services', async () => {
  const response = await worker.fetch(new Request('https://staging.qabs1.store/'), env);
  assert.equal(response.status, 200);
  assert.match(response.headers.get('content-type') || '', /text\/html/);
  const html = await response.text();
  assert.match(html, /QABS STAGING/);
  assert.match(html, /بوابة قبس الرقمية/);
  assert.match(html, /فتح صفحة الدخول/);
  assert.match(html, /خدمات التأسيس:/);
  for (const label of [
    'تأسيس الشركات الأمريكية', 'الامتثال والتجديدات', 'الدفع وحسابات الأعمال',
    'الهوية البصرية', 'المواقع والأنظمة المخصصة', 'التسويق وإدارة التواصل',
    'الاستشارات وتنظيم الأعمال', 'الحلول الرقمية والأتمتة'
  ]) assert.ok(html.includes(label), 'missing service label: ' + label);
  assert.doesNotMatch(html, /qabs-portal-preview\.pages\.dev|FRONTEND_ORIGIN/);
});


test('workspace exposes authenticated RTL dashboard and tenant-backed stores view', async () => {
  const { readFile } = await import('node:fs/promises');
  const source = await readFile(new URL('../infrastructure/cloudflare/workers/qabs-isolated-staging-worker-staging/entrypoint.mjs', import.meta.url), 'utf8');
  assert.match(source, /url\.pathname === '\/workspace\/stores'/);
  assert.match(source, /workspacePage\(user, true\)/);
  const ui = await readFile(new URL('../infrastructure/cloudflare/workers/qabs-isolated-staging-worker-staging/workspace-ui.mjs', import.meta.url), 'utf8');
  assert.match(ui, /\/api\/platform\/stores/);
  assert.match(ui, /method:'POST'/);
  assert.match(ui, /headers\['x-csrf-token'\]=await csrfToken\(\)/);
  assert.match(ui, /href="\/workspace\/stores"/);
  assert.match(ui, /@media\(max-width:760px\)/);
  assert.match(source, /dir=\"rtl\"/);
  const commerceSource = await readFile(new URL('../infrastructure/cloudflare/workers/qabs-isolated-staging-worker-staging/commerce.mjs', import.meta.url), 'utf8');
  assert.match(commerceSource, /WHERE tenant_id = \?1 ORDER BY created_at DESC/);
});


test('session CSRF tokens bind to the selected session and reject another session', async () => {
  const origin = 'https://staging.qabs1.store';
  async function issue(cookie) {
    const response = await worker.fetch(new Request(origin + '/api/auth/csrf', { headers: { cookie } }), env);
    return { token: (await response.json()).csrfToken, cookie: response.headers.get('set-cookie').split(';')[0] };
  }
  const a = await issue('__Host-qabs_session=synthetic-a');
  const b = await issue('__Host-qabs_session=synthetic-b');
  assert.notEqual(a.token, b.token);
  for (const method of ['POST', 'PUT', 'PATCH', 'DELETE']) {
    const request = new Request(origin + '/api/not-a-route', { method, headers: {
      origin, cookie: '__Host-qabs_session=synthetic-b; ' + a.cookie, 'x-csrf-token': a.token
    } });
    assert.equal((await worker.fetch(request, env)).status, 403);
  }
  const accepted = await worker.fetch(new Request(origin + '/api/not-a-route', { method: 'POST', headers: {
    origin, cookie: '__Host-qabs_session=synthetic-a; ' + a.cookie, 'x-csrf-token': a.token
  } }), env);
  assert.equal(accepted.status, 404);
  const legacy = await issue('qabs_staging_session=synthetic-legacy');
  assert.notEqual(legacy.token, a.token);
  assert.equal((await worker.fetch(new Request(origin + '/api/not-a-route', { method: 'POST', headers: {
    origin, cookie: 'qabs_staging_session=synthetic-legacy; ' + legacy.cookie, 'x-csrf-token': legacy.token
  } }), env)).status, 404);
  const both = await issue('__Host-qabs_session=synthetic-a; qabs_staging_session=synthetic-legacy');
  assert.equal(both.token, a.token);
});


test('recovered service mutations cannot bypass the isolated worker origin and CSRF guard', async () => {
  for (const path of ['/recovered-formation/api/test', '/recovered-dashboard/api/test', '/recovered-commerce/api/test']) {
    const response = await worker.fetch(new Request('https://staging.qabs1.store' + path, { method: 'POST', headers: { origin: 'https://attacker.example' } }), env);
    assert.equal(response.status, 403, path);
    assert.deepEqual(await response.json(), { error: 'ORIGIN_NOT_ALLOWED' });
    const missing = await worker.fetch(new Request('https://staging.qabs1.store' + path, { method: 'POST', headers: { origin: 'https://staging.qabs1.store' } }), env);
    assert.equal(missing.status, 403, path);
    assert.deepEqual(await missing.json(), { error: 'CSRF_INVALID' });
  }
});
