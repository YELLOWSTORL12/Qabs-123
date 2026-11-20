import { runRoleCompatibilityRehearsal } from '../experiments/migration/role-compat-rehearsal.mjs';

const result = runRoleCompatibilityRehearsal([
  { tenantId: 'tenant-synthetic-a', userId: 'user-owner', role: 'owner' },
  { tenantId: 'tenant-synthetic-a', userId: 'user-staff', role: 'staff' },
  { tenantId: 'tenant-synthetic-b', userId: 'user-viewer', role: 'viewer' },
]);

if (result.executable !== false || !result.backupVerified || !result.backfillPreservedLegacySelectors || !result.dualReadMappedAliases || !result.rollbackVerified || result.externalWrites) {
  throw new Error('MIGRATION_REHEARSAL_FAILED');
}
console.log(JSON.stringify({ rehearsal: 'PASS_LOCAL_ONLY', backup: 'verified_sha256_in_memory', backfill: 'synthetic_only', dualRead: 'legacy_selectors_preserved', rollback: 'verified_snapshot_restored', externalWrites: false }));
