import test from 'node:test';
import assert from 'node:assert/strict';
import { runRoleCompatibilityRehearsal, dualReadCapability } from '../../experiments/migration/role-compat-rehearsal.mjs';

test('migration rehearsal is synthetic, verified, dual-read compatible, and rollback-safe', () => {
  const result = runRoleCompatibilityRehearsal([
    { tenantId: 'tenant-a', userId: 'owner', role: 'owner' },
    { tenantId: 'tenant-a', userId: 'staff', role: 'staff' },
    { tenantId: 'tenant-b', userId: 'viewer', role: 'viewer' },
  ]);
  assert.equal(result.executable, false);
  assert.equal(result.backupVerified, true);
  assert.equal(result.backfillPreservedLegacySelectors, true);
  assert.equal(result.dualReadMappedAliases, true);
  assert.equal(result.rollbackVerified, true);
  assert.equal(result.externalWrites, false);
  assert.equal(dualReadCapability('staff'), 'member');
  assert.equal(dualReadCapability('viewer'), 'member');
});

test('unknown roles fail closed before any projection', () => {
  assert.throws(() => runRoleCompatibilityRehearsal([{ tenantId: 'tenant-a', userId: 'u', role: 'root' }]), /UNKNOWN_ROLE/);
});
