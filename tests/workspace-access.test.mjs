import test from 'node:test';
import assert from 'node:assert/strict';
import { workspaceAccess, normalizedWorkspaceHash } from '../src/utils/workspace-access.mjs';

test('only an authenticated server session opens the workspace UI', () => {
  assert.equal(workspaceAccess('authenticated'),'allow');
  assert.equal(workspaceAccess('checking'),'checking');
  assert.equal(workspaceAccess('guest'),'login');
  assert.equal(workspaceAccess('unavailable'),'unavailable');
  assert.equal(workspaceAccess('anything-else'),'unavailable');
});
test('legacy store URLs retain the intended workspace destination', () => {
  assert.equal(normalizedWorkspaceHash('#/stores'),'#/workspace/stores');
  assert.equal(normalizedWorkspaceHash('#/stores/new'),'#/workspace/create-store');
  assert.equal(normalizedWorkspaceHash('#/workspace/orders'),'#/workspace/orders');
});
test('guest demo is restricted to the exact isolated preview hostname', () => {
  const host='qabs-portal-ui-preview-20261204.httpsstagingqabs1store.workers.dev';
  assert.equal(workspaceAccess('guest',host),'demo');
  assert.equal(workspaceAccess('authenticated',host),'allow');
  assert.equal(workspaceAccess('checking',host),'checking');
  assert.equal(workspaceAccess('unavailable',host),'unavailable');
  for (const name of ['portal.qabs1.store','localhost',host+'.evil.test','qabs-portal-ui-preview-20261204.httpsstagingqabs1store.workers.dev.evil.test','']) assert.equal(workspaceAccess('guest',name),'login');
});
