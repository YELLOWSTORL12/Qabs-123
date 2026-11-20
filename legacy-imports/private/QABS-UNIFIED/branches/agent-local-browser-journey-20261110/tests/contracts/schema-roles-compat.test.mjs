import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';
import { normalizeTenantRole, requireTenantMembership } from '../../packages/permissions/index.mjs';

function db() {
  const database = new DatabaseSync(':memory:');
  database.exec(readFileSync(new URL('../../apps/staging-journey/schema.sql', import.meta.url), 'utf8'));
  return database;
}

test('local schema reads and writes canonical member while retaining legacy aliases', () => {
  const database = db();
  database.exec(`
    INSERT INTO users (id, email, password_hash, password_salt) VALUES
      ('u-member', 'member@example.test', 'x', 'x'),
      ('u-staff', 'staff@example.test', 'x', 'x'),
      ('u-viewer', 'viewer@example.test', 'x', 'x');
    INSERT INTO tenants (id, name, status) VALUES
      ('t-1', 'Synthetic tenant', 'approved'),
      ('t-2', 'Other tenant', 'approved');
    INSERT INTO memberships (user_id, tenant_id, role) VALUES
      ('u-member', 't-1', 'member'),
      ('u-staff', 't-1', 'staff'),
      ('u-viewer', 't-1', 'viewer'),
      ('u-member', 't-2', 'member');
  `);

  const rows = database.prepare(
    'SELECT user_id AS userId, tenant_id AS tenantId, role FROM memberships ORDER BY user_id, tenant_id',
  ).all();
  assert.deepEqual(rows.map(({ role }) => role), ['member', 'member', 'staff', 'viewer']);
  assert.equal(rows.filter((row) => row.userId === 'u-member' && row.tenantId === 't-1')[0].role, 'member');
  assert.equal(normalizeTenantRole('staff'), 'member');
  assert.equal(normalizeTenantRole('viewer'), 'member');
});

test('synthetic session lookup keeps tenant isolation and canonical role mapping', () => {
  const database = db();
  database.exec(`
    INSERT INTO users (id, email, password_hash, password_salt)
      VALUES ('u-member', 'member@example.test', 'x', 'x');
    INSERT INTO tenants (id, name, status) VALUES
      ('t-1', 'Synthetic tenant', 'approved'),
      ('t-2', 'Other tenant', 'approved');
    INSERT INTO memberships (user_id, tenant_id, role) VALUES
      ('u-member', 't-1', 'member'),
      ('u-member', 't-2', 'viewer');
    INSERT INTO sessions (token_hash, user_id, expires_at)
      VALUES ('hash-1', 'u-member', '2099-01-01T00:00:00.000Z');
  `);
  const session = database.prepare(
    'SELECT token_hash AS tokenHash, user_id AS userId FROM sessions WHERE token_hash = ?',
  ).get('hash-1');
  assert.deepEqual({ ...session }, { tokenHash: 'hash-1', userId: 'u-member' });

  const memberships = database.prepare(
    'SELECT tenant_id AS tenantId, role FROM memberships WHERE user_id = ? AND tenant_id = ?',
  );
  const tenantOneRows = memberships.all('u-member', 't-1').map((row) => ({ ...row }));
  assert.deepEqual(tenantOneRows, [{ tenantId: 't-1', role: 'member' }]);
  const tenantTwoRows = memberships.all('u-member', 't-2').map((row) => ({ ...row }));
  assert.deepEqual(tenantTwoRows, [{ tenantId: 't-2', role: 'viewer' }]);

  const principal = { id: session.userId, memberships: tenantOneRows };
  assert.equal(requireTenantMembership(principal, 't-1').canonicalRole, 'member');
  assert.throws(() => requireTenantMembership(principal, 't-2'), /FORBIDDEN/);
});

test('schema rejects unknown roles while accepting a canonical member write', () => {
  const database = db();
  database.exec(`
    INSERT INTO users (id, email, password_hash, password_salt)
      VALUES ('u-1', 'u@example.test', 'x', 'x');
    INSERT INTO tenants (id, name, status) VALUES ('t-1', 'Synthetic tenant', 'approved');
  `);
  database.prepare('INSERT INTO memberships (user_id, tenant_id, role) VALUES (?, ?, ?)').run('u-1', 't-1', 'member');
  assert.throws(
    () => database.prepare('INSERT INTO memberships (user_id, tenant_id, role) VALUES (?, ?, ?)').run('u-1', 't-1', 'future-role'),
    /CHECK constraint failed/,
  );
});
