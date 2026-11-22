import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const root = new URL('../infrastructure/cloudflare/workers/qabs-digital-portal-staging/', import.meta.url);
const read = name => readFile(new URL(name, root), 'utf8');

test('customer stores hub does not load legacy commerce UI or its separate session bridge', async () => {
  const ui = await read('ui-templates.mjs');
  const home = await read('stores-home.mjs');
  const packed = await read('workspace-stores-ui-packed.mjs');
  const worker = await read('worker.mjs');
  assert.equal(ui.includes("integrateStoreLinks"), false);
  assert.equal(ui.includes("native-products.mjs"), false);
  assert.equal(worker.includes("storeLinksRoute"), false);
  assert.equal(worker.includes("STORE_LINKS_ENABLED"), false);
  assert.equal(home.includes("/stores/legacy"), false);
  assert.ok(home.includes('function management(){\\n return;'));
  assert.equal(packed.includes("/stores/link/"), false);
  assert.equal(packed.includes("/stores/products"), false);
  assert.equal(packed.includes("/stores/manage"), false);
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

test('legacy commerce bridge remains isolated and is not presented as a customer portal feature', async () => {
  const bridge = await read('store-links.mjs');
  const ui = await read('ui-templates.mjs');
  assert.match(bridge, /qs_session=/);
  assert.equal(ui.includes("integrateStoreLinks"), false);
});
