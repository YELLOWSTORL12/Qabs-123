import test from 'node:test';
import assert from 'node:assert/strict';
import { formationRoute, selectionFromBody } from '../infrastructure/cloudflare/workers/qabs-isolated-staging-worker-staging/formation.mjs';

const valid = {
  attempt_id: '123e4567-e89b-42d3-a456-426614174000',
  entity: 'LLC',
  state: 'WY',
  company_name: 'QABS TEST LLC',
  activity: 'Digital services',
  package: 'starter',
  addons: ['ein', 'operating_agreement']
};

test('formation selection validator preserves package and add-on pricing in cents', () => {
  const value = selectionFromBody(valid);
  assert.equal(value.service_cents, 12000);
  assert.equal(value.currency, 'USD');
  assert.equal(value.checkoutReady, false);
  assert.equal(value.totalPayable, null);
  assert.deepEqual(value.addons, ['ein', 'operating_agreement']);
  assert.equal(selectionFromBody({ ...valid, entity: 'C-Corp' }).entity, 'C-Corp');
  assert.equal(selectionFromBody({ ...valid, entity: 'Corporation' }), null);
});

test('formation selection validator rejects invalid state, package, duplicate and included add-ons', () => {
  assert.equal(selectionFromBody({ ...valid, state: 'XX' }), null);
  assert.equal(selectionFromBody({ ...valid, package: 'unknown' }), null);
  assert.equal(selectionFromBody({ ...valid, addons: ['ein', 'ein'] }), null);
  assert.equal(selectionFromBody({ ...valid, package: 'complete', addons: ['ein'] }), null);
  assert.equal(selectionFromBody({ ...valid, attempt_id: 'not-a-uuid' }), null);
});

test('full formation page and its assets are served from the isolated worker route', async () => {
  const page = await formationRoute(new Request('https://staging.example.invalid/studio/formation'), {}, new URL('https://staging.example.invalid/studio/formation'));
  assert.equal(page.status, 200);
  assert.match(page.headers.get('content-type'), /text\/html/);
  assert.equal(page.headers.get('set-cookie'), null, 'HTML must not replace the session-bound CSRF cookie');
  const html = await page.text();
  assert.match(html, /تأسيس الشركات الأمريكية/);
  assert.match(html, /\/studio\/formation\.css/);
  assert.match(html, /\/studio\/formation\.js/);

  const css = await formationRoute(new Request('https://staging.example.invalid/studio/formation.css'), {}, new URL('https://staging.example.invalid/studio/formation.css'));
  const js = await formationRoute(new Request('https://staging.example.invalid/studio/formation.js'), {}, new URL('https://staging.example.invalid/studio/formation.js'));
  assert.match(css.headers.get('content-type'), /text\/css/);
  assert.match(js.headers.get('content-type'), /javascript/);
  assert.ok((await css.text()).length > 1000);
  const script = await js.text();
  assert.ok(script.includes('/studio/api/formation-selections'));
  assert.ok(script.includes("a.href='/login?portal=workspace'"));
  assert.ok(script.includes("a.href='/workspace'"));
  assert.ok(script.includes("entity:s.entity==='C-Corp'?'C-Corp':'LLC'"));
  assert.ok(!script.includes("a.href='/studio';"));
});

test('formation details and private document endpoints fail closed until encryption and private storage are configured', async () => {
  const source = await (await import('node:fs/promises')).readFile(new URL('../infrastructure/cloudflare/workers/qabs-isolated-staging-worker-staging/formation.mjs', import.meta.url), 'utf8');
  assert.match(source, /FORMATION_PRIVATE_DATA_NOT_CONFIGURED/);
  assert.match(source, /payments: false/);
  assert.match(source, /staging_requests/);
  assert.doesNotMatch(source, /INSERT INTO requests\s*\(/);
});

test('authenticated workspace links to the complete formation page', async () => {
  const fs = await import('node:fs/promises');
  const source = await fs.readFile(new URL('../infrastructure/cloudflare/workers/qabs-isolated-staging-worker-staging/workspace-ui.mjs', import.meta.url), 'utf8');
  assert.match(source, /href="\/studio\/formation"/);
  assert.match(source, /تأسيس الشركات الأمريكية/);
});

test('formation page preserves selected C-Corp type in save, reload and change-detection payloads', async () => {
  const response = await formationRoute(new Request('https://staging.example.invalid/studio/formation.js'), {}, new URL('https://staging.example.invalid/studio/formation.js'));
  const script = await response.text();
  assert.ok(script.includes("data={entity:sel.type==='c-corp'?'C-Corp':'LLC'"));
  assert.ok(script.includes("current={entity:s.type==='c-corp'?'C-Corp':'LLC'"));
  assert.ok(script.includes("lastPayload=JSON.stringify({entity:s.entity==='C-Corp'?'C-Corp':'LLC'"));
  assert.ok(script.includes("s.entity==='C-Corp'?'c-corp':'llc'"));
});
