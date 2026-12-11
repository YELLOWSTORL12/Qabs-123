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
