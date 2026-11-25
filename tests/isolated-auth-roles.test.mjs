import test from 'node:test';
import assert from 'node:assert/strict';
import { AUTH_SCHEMA, normalizeEmail, validateCredentials } from '../infrastructure/cloudflare/workers/qabs-isolated-staging-worker-staging/auth.mjs';
import { hasPlatformRole, isAdmin } from '../infrastructure/cloudflare/workers/qabs-isolated-staging-worker-staging/commerce.mjs';

test('isolated identity schema stores auditable, revocable server-side role grants', () => {
  assert.match(AUTH_SCHEMA, /CREATE TABLE IF NOT EXISTS staging_user_role_grants/);
  assert.match(AUTH_SCHEMA, /granted_by TEXT REFERENCES staging_users/);
  assert.match(AUTH_SCHEMA, /revoked_by TEXT REFERENCES staging_users/);
  assert.match(AUTH_SCHEMA, /revoked_at TEXT/);
  assert.match(AUTH_SCHEMA, /reason TEXT NOT NULL/);
  assert.match(AUTH_SCHEMA, /CREATE UNIQUE INDEX IF NOT EXISTS idx_staging_active_user_role/);
});

test('new account credentials are normalized and constrained', () => {
  assert.equal(normalizeEmail('  USER@Example.COM '), 'user@example.com');
  assert.deepEqual(validateCredentials(' USER@example.com ', 'long-password-123'), {
    ok: true,
    email: 'user@example.com'
  });
  assert.equal(validateCredentials('not-an-email', 'long-password-123').ok, false);
  assert.equal(validateCredentials('user@example.com', 'short').ok, false);
});

test('role grant schema does not accept arbitrary role strings', () => {
  assert.match(AUTH_SCHEMA, /CHECK\(role IN \('customer', 'admin', 'super_admin', 'staff', 'partner', 'store_owner', 'store_staff', 'support_agent', 'compliance_officer'\)\)/);
});

test('platform role authorization accepts server-derived multi-role arrays', () => {
  assert.equal(hasPlatformRole({ id: 'u1', role: 'customer', roles: ['customer', 'super_admin'] }, 'super_admin'), true);
  assert.equal(hasPlatformRole({ id: 'u2', role: 'customer', roles: ['customer'] }, 'super_admin'), false);
  assert.equal(isAdmin({ id: 'u3', role: 'customer', roles: ['customer', 'admin'] }, null), true);
  assert.equal(isAdmin({ id: 'u4', role: 'customer', roles: ['customer'] }, { role: 'owner' }), false);
});
