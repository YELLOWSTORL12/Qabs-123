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

  assert.ok(ui.includes('STORE_LINK_JS'));
  assert.ok(ui.includes('STORE_LINK_CSS'));
  assert.ok(worker.includes('storeLinksRoute(req,env,path'));
  assert.equal(home.includes('/stores/legacy'), false);
  assert.ok(home.includes('function management(){\\n return;'));
  assert.ok(linkUi.includes('/stores/link/'));
  assert.ok(linkUi.includes('/api/store-workspace'));
  assert.ok(linkUi.includes('/login?portal=commerce'));
  assert.ok(linkUi.includes("'/stores-v2/'+k"));
  assert.ok(linkApi.includes('qs_session='));
  assert.ok(linkApi.includes('store_not_owned'));
  assert.ok(linkApi.includes('explicit_confirmation_required'));
  assert.ok(packed.includes("'/stores/all'"));
});

test('customer store workspace operations remain scoped to the unified Studio user and workspace membership', async () => {
  const api = await read('workspace-stores.mjs');
  assert.ok(api.includes('user(req,env)'));
  assert.ok(api.includes('project_memberships'));
  assert.ok(api.includes('user_id=?'));
  assert.ok(api.includes('/api/workspace-stores'));
  assert.ok(api.includes('/api/workspace-store-options'));
  assert.ok(api.includes('operational_commerce_migrated:false'));
  assert.equal(api.includes('qs_session'), false);
});

test('commerce linking requires explicit account ownership and never merges accounts automatically', async () => {
  const identity = await read('../qabs-stores/identity-link.mjs');
  const bridge = await read('store-links.mjs');
  const ui = await read('ui-templates.mjs');
  assert.ok(identity.includes('qs_session='));
  assert.ok(identity.includes('automaticEmailMatching:false'));
  assert.ok(identity.includes('explicit_confirmation_required'));
  assert.ok(bridge.includes('store_not_owned'));
  assert.ok(ui.includes('STORE_LINK_JS'));
});
