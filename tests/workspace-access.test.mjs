import { test } from 'node:test';
import assert from 'node:assert/strict';
import { requiresAuthenticatedWorkspace } from '../src/utils/workspace-access.mjs';

test('workspace and account management modes require a verified session', () => {
  for (const mode of ['portal', 'store_builder', 'billing', 'admin', 'template_hub']) {
    assert.equal(requiresAuthenticatedWorkspace(mode), true, mode);
  }
});

test('public landing mode remains available without a session', () => {
  assert.equal(requiresAuthenticatedWorkspace('landing'), false);
});
