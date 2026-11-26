import test from 'node:test';
import assert from 'node:assert/strict';
import worker from '../infrastructure/cloudflare/workers/qabs-isolated-staging-worker-staging/entrypoint.mjs';
import {
  EXPECTED_D1_NAME, EXPECTED_D1_UUID, EXPECTED_R2_BUCKET
} from '../infrastructure/cloudflare/workers/qabs-isolated-staging-worker-staging/manifest-guard.mjs';

const env = {
  DB: {}, DOCUMENTS_R2: {},
  QABS_STAGING_ENV: 'staging',
  QABS_STAGING_D1_UUID: EXPECTED_D1_UUID,
  QABS_STAGING_D1_NAME: EXPECTED_D1_NAME,
  QABS_STAGING_DOCUMENTS_R2_BUCKET: EXPECTED_R2_BUCKET,
    RECOVERED_FORMATION: { fetch: async () => new Response('synthetic') },
    RECOVERED_DASHBOARD: { fetch: async () => new Response('synthetic') },
    RECOVERED_COMMERCE: { fetch: async () => new Response('synthetic') }
};

test('formation page and its CSS/JS are served from the isolated worker with same-origin assets', async () => {
  const page = await worker.fetch(new Request('https://staging.example.invalid/studio/formation'), env);
  assert.equal(page.status, 200);
  assert.match(page.headers.get('content-type') || '', /text\/html/);
  assert.equal(page.headers.get('set-cookie'), null, 'HTML must not replace the session-bound CSRF cookie');
  const html = await page.text();
  assert.match(html, /تأسيس الشركات الأمريكية/);
  assert.match(html, /حفظ بيانات النشاط والملاك الخاصة غير مفعّل/);
  assert.match(html, /id="saveDetails" disabled/);
  assert.match(html, /id="uploadPassport" disabled/);
  assert.match(html, /id="uploadAddress" disabled/);
  assert.match(html, /\/studio\/formation\.css/);
  assert.match(html, /\/studio\/formation\.js/);

  const css = await worker.fetch(new Request('https://staging.example.invalid/studio/formation.css'), env);
  const js = await worker.fetch(new Request('https://staging.example.invalid/studio/formation.js'), env);
  assert.equal(css.status, 200);
  assert.equal(js.status, 200);
  assert.match(css.headers.get('content-type') || '', /text\/css/);
  assert.match(js.headers.get('content-type') || '', /javascript/);
  assert.ok((await css.text()).length > 1000);
  const script = await js.text();
  assert.ok(script.includes('/studio/api/formation-selections'));
  assert.ok(script.includes("a.href='/login?portal=workspace'"));
  assert.ok(!script.includes("a.href='/studio'"));
});

test('formation mutations are CSRF-protected before authentication or database access', async () => {
  const response = await worker.fetch(new Request('https://staging.example.invalid/studio/api/formation-selections', {
    method: 'POST',
    headers: { origin: 'https://staging.example.invalid', 'content-type': 'application/json' },
    body: JSON.stringify({})
  }), env);
  assert.equal(response.status, 403);
  assert.deepEqual(await response.json(), { error: 'CSRF_INVALID' });
});

test('formation page is also reachable through the legacy workspace route', async () => {
  const response = await worker.fetch(new Request('https://staging.example.invalid/workspace/formation'), env);
  assert.equal(response.status, 200);
  assert.match(await response.text(), /تأسيس الشركات الأمريكية/);
});
