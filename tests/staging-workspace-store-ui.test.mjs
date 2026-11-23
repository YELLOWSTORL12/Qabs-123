import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const root = new URL('../infrastructure/cloudflare/workers/qabs-isolated-staging-worker-staging/', import.meta.url);
const workspace = await readFile(new URL('workspace-ui.mjs', root), 'utf8');
const entry = await readFile(new URL('entrypoint.mjs', root), 'utf8');

test('workspace UI is wired to the authenticated staging workspace', () => {
  assert.match(entry, /renderWorkspace\(user, pageShell, escapeHtml\)/);
  assert.match(workspace, /\/api\/platform\/requests/);
  assert.match(workspace, /\/api\/platform\/admin\/requests/);
});

test('workspace store controls call tenant-scoped store, product and order APIs', () => {
  assert.match(workspace, /POST',body:JSON\.stringify\(\{name:el\('store-name'\)/);
  assert.match(workspace, /\/api\/native-commerce\/stores\/.*\/products/);
  assert.match(workspace, /\/api\/native-commerce\/stores\/.*\/orders/);
  assert.match(workspace, /\/api\/platform\/admin\/stores/);
});
