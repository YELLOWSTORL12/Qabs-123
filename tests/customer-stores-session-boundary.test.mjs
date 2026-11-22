import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const root = new URL('../infrastructure/cloudflare/workers/qabs-digital-portal-staging/', import.meta.url);
const read = name => readFile(new URL(name, root), 'utf8');

test('customer store linking UI and owner-verified API are loaded through the unified Studio worker', async () => {
  const ui = await read('ui-templates.mjs');
  const home = await read('stores-home.mjs');
  const packed = await read('workspace-stores-ui-packed.mjs');
  const linkUi = await read('store-links-ui-packed.mjs');
  const linkApi = await read('store-links.mjs');
  const worker = await read('worker.mjs');
  assert.match(ui, /STORE_LINK_JS/);
  assert.match(ui, /STORE_LINK_CSS/);
  assert.match(worker, /storeLinksRoute/);
  assert.ok(worker.includes('storeLinksRoute(req,env,path'));

  assert.equal(home.includes("/stores/legacy"), false);
  assert.match(home, /function management\\(\\)\\{\\s*return;/);
  assert.match(linkUi, /\\/stores\\/link\\//);
  assert.match(linkUi, /\\/api\\/store-workspace/);
  assert.match(linkUi, /\\/login\\?portal=commerce/);
  assert.match(linkUi, /\\/stores-v2\\/\+k/);
  assert.match(linkApi, /qs_session=/);
  assert.match(linkApi, /store_not_owned/);
  assert.match(linkApi, /explicit_confirmation_required/);
  assert.ok(packed.includes("'/stores/all'"));
});

test('customer store workspace operations use the unified Studio user and workspace membership', async () => {
  const api = await read('workspace-stores.mjs');
  assert.match(api, /user\(req,env\)/);
  assert.match(api, /project_memberships[\s\S]*?user_id=\?/);
  assert.match(api, /\/api\/workspace-stores/);
  assert.match(api, /\/api\/workspace-store-options/);
  assert.match(api, /operational_commerce_migrated:false/);
  assert.equal(api.includes('qs_session'), false);
});

test('commerce linking requires explicit account ownership and never merges accounts automatically', async () => {
  const bridge = await read('store-links.mjs');
  const ui = await read('ui-templates.mjs');
  assert.match(bridge, /qs_session=/);
  assert.match(bridge, /automaticEmailMatching:false/);
  assert.match(bridge, /explicit_confirmation_required/);
  assert.match(ui, /STORE_LINK_JS/);
});
