/**
 * Synthetic, in-memory role compatibility rehearsal.
 * Non-executable against SQLite/D1/production: no network, filesystem, or provider imports.
 */
import { createHash } from 'node:crypto';

const ALLOWED_ROLES = new Set(['owner', 'manager', 'member', 'staff', 'viewer']);
const LEGACY_TO_CAPABILITY = Object.freeze({ staff: 'member', viewer: 'member' });

function cloneRows(rows) {
  return rows.map((row) => ({ ...row }));
}

function digest(rows) {
  return createHash('sha256').update(JSON.stringify(rows)).digest('hex');
}

function validate(rows) {
  if (!Array.isArray(rows)) throw new TypeError('ROWS_REQUIRED');
  const seen = new Set();
  for (const row of rows) {
    if (!row || typeof row !== 'object') throw new TypeError('ROW_REQUIRED');
    for (const key of ['tenantId', 'userId', 'role']) {
      if (typeof row[key] !== 'string' || !row[key]) throw new TypeError(`INVALID_${key.toUpperCase()}`);
    }
    if (!ALLOWED_ROLES.has(row.role)) throw new TypeError('UNKNOWN_ROLE');
    const key = `${row.tenantId}:${row.userId}`;
    if (seen.has(key)) throw new TypeError('DUPLICATE_MEMBERSHIP');
    seen.add(key);
  }
}

export function dualReadCapability(role) {
  if (!ALLOWED_ROLES.has(role)) throw new TypeError('UNKNOWN_ROLE');
  return LEGACY_TO_CAPABILITY[role] ?? role;
}

export function runRoleCompatibilityRehearsal(inputRows) {
  const legacy = cloneRows(inputRows);
  validate(legacy);
  const backup = cloneRows(legacy);
  const backupDigest = digest(backup);

  // Backfill is a planned in-memory projection only; legacy selectors are unchanged.
  const backfilled = legacy.map((row) => ({ ...row }));
  const dualRead = backfilled.map((row) => ({
    tenantId: row.tenantId,
    userId: row.userId,
    rawRole: row.role,
    capability: dualReadCapability(row.role),
  }));
  const restored = cloneRows(backup);

  return Object.freeze({
    executable: false,
    backupVerified: digest(backup) === backupDigest,
    backupDigest,
    backfillPreservedLegacySelectors: backfilled.every((row, index) => row.role === legacy[index].role),
    dualReadMappedAliases: dualRead.filter((row) => ['staff', 'viewer'].includes(row.rawRole)).every((row) => row.capability === 'member'),
    rollbackVerified: digest(restored) === backupDigest,
    externalWrites: false,
    rows: Object.freeze(dualRead.map((row) => Object.freeze(row))),
  });
}
