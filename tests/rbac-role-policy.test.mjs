import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { mapServerRole, SERVER_ROLE_KEYS as UI_SERVER_ROLE_KEYS } from '../src/services/studioApi.mjs';
import { SERVER_ROLE_KEYS, canManageOwnStoreDrafts, canReviewStores } from '../infrastructure/cloudflare/worker-template/src/index.mjs';

test('D1, Worker and Studio share the exact seven-role server contract', () => {
  const expected = ['owner', 'admin', 'staff', 'customer', 'partner', 'store_owner', 'store_staff'];
  const schema = readFileSync(new URL('../migrations/0001_qabs_core.sql', import.meta.url), 'utf8');
  const roleConstraint = schema.match(/role_key TEXT NOT NULL UNIQUE CHECK \\(role_key IN \\(([^)]+)\\)\\)/)?.[1] || '';
  const schemaRoles = [...roleConstraint.matchAll(/'([^']+)'/g)].map(match => match[1]);
  assert.deepEqual(schemaRoles, expected);
  assert.deepEqual(SERVER_ROLE_KEYS, expected);
  assert.deepEqual(UI_SERVER_ROLE_KEYS, expected);
});

test('every canonical server role maps to its distinct least-privilege UI role', () => {
  const expected = {
    owner: 'super_admin',
    admin: 'admin',
    staff: 'staff',
    customer: 'customer',
    partner: 'partner',
    store_owner: 'store_owner',
    store_staff: 'store_staff'
  };
  for (const [serverRole, uiRole] of Object.entries(expected)) {
    assert.equal(mapServerRole(serverRole), uiRole, serverRole);
  }
});

test('unknown, malformed and unapproved roles fail closed', () => {
  for (const role of ['compliance_officer', 'ADMIN', 'merchant', 'support_agent', '', null, undefined, 7]) {
    assert.equal(mapServerRole(role), null, String(role));
    assert.equal(canManageOwnStoreDrafts(role), false, String(role));
    assert.equal(canReviewStores(role), false, String(role));
  }
});

test('only owner and admin can access the global store review queue and transitions', () => {
  assert.equal(canReviewStores('owner'), true);
  assert.equal(canReviewStores('admin'), true);
  for (const role of ['staff', 'customer', 'partner', 'store_owner', 'store_staff']) {
    assert.equal(canReviewStores(role), false, role);
  }
});

test('only owner, customer, partner and store_owner can manage their own store drafts', () => {
  for (const role of ['owner', 'customer', 'partner', 'store_owner']) {
    assert.equal(canManageOwnStoreDrafts(role), true, role);
  }
  for (const role of ['admin', 'staff', 'store_staff']) {
    assert.equal(canManageOwnStoreDrafts(role), false, role);
  }
});
