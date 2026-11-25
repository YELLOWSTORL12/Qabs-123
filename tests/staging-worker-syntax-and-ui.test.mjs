import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { spawnSync } from 'node:child_process';
import vm from 'node:vm';
import { renderWorkspace } from '../infrastructure/cloudflare/workers/qabs-isolated-staging-worker-staging/workspace-ui.mjs';

const root = new URL('../infrastructure/cloudflare/workers/qabs-isolated-staging-worker-staging/', import.meta.url);
const workerFiles = ['auth.mjs','platform.mjs','commerce.mjs','native-store-commerce.mjs','entrypoint.mjs','workspace-ui.mjs'];

test('all staging worker modules pass Node syntax parsing', async () => {
  for (const file of workerFiles) {
    const path = new URL(file, root);
    const result = spawnSync(process.execPath, ['--check', path.pathname], { encoding: 'utf8' });
    assert.equal(result.status, 0, file + ': ' + result.stderr);
  }
});

test('rendered workspace inline script parses as JavaScript', () => {
  const html = renderWorkspace({ email: 'test@example.invalid', role: 'customer', roles: [] }, (_title, body, script) => body + script, value => String(value));
  const start = html.indexOf('<script>');
  const end = html.indexOf('</script>', start);
  assert.ok(start >= 0 && end > start, 'workspace script exists');
  assert.doesNotThrow(() => new vm.Script(html.slice(start + 8, end)));
  assert.ok(!html.includes('id="admin-stores"'), 'customer HTML must not render platform store review controls');
  const adminHtml = renderWorkspace({ email: 'admin@example.invalid', role: 'admin', roles: ['super_admin'] }, (_title, body, script) => body + script, value => String(value));
  assert.ok(adminHtml.includes('id="admin-stores"'), 'explicit platform admins see the review panel');
});

test('workspace endpoints match service, store, product and order route handlers', async () => {
  const ui = await readFile(new URL('workspace-ui.mjs', root), 'utf8');
  const platform = await readFile(new URL('platform.mjs', root), 'utf8');
  const commerce = await readFile(new URL('commerce.mjs', root), 'utf8');
  const native = await readFile(new URL('native-store-commerce.mjs', root), 'utf8');
  for (const path of ['/api/platform/requests','/api/platform/admin/requests','/api/platform/stores','/api/platform/admin/stores']) assert.ok(ui.includes(path));
  assert.ok(commerce.includes("url.pathname === base + '/stores'"));
  assert.ok(commerce.includes("url.pathname === base + '/admin/stores'"));
  for (const resource of ['products','orders']) assert.ok(native.includes("resource==='" + resource + "'"));
  assert.ok(platform.includes("'request.status.updated'"));
});

test('client role mapping preserves admin and super_admin as distinct server roles', async () => {
  const context = await readFile(new URL('../src/context/AppContext.tsx', import.meta.url), 'utf8');
  const types = await readFile(new URL('../src/types/index.ts', import.meta.url), 'utf8');
  assert.match(types, /UserRole = [^;]*'admin'/);
  assert.match(context, /role: mapServerRole\(profile\.role\)/);
  const { mapServerRole } = await import('../src/utils/workspace-access.mjs');
  assert.equal(mapServerRole('admin'), 'admin');
  assert.equal(mapServerRole('super_admin'), 'super_admin');
  assert.doesNotMatch(context, /profile\.role === 'admin'\s*\?\s*'super_admin'/);
});

test('admin navigation and admin workspace require an explicit server role', async () => {
  const header = await readFile(new URL('../src/components/Header.tsx', import.meta.url), 'utf8');
  const adminView = await readFile(new URL('../src/components/AdminView.tsx', import.meta.url), 'utf8');
  assert.match(header, /user\.role === 'admin' \|\| user\.role === 'super_admin'/);
  assert.match(adminView, /canAccessAdmin\(user\.role\)/);
  const { canAccessAdmin } = await import('../src/utils/workspace-access.mjs');
  assert.equal(canAccessAdmin('customer'), false);
  assert.equal(canAccessAdmin('super_admin'), true);
  assert.doesNotMatch(header, /switchRole\(r\.role\);\s*setMode\('admin'\)/);
});
