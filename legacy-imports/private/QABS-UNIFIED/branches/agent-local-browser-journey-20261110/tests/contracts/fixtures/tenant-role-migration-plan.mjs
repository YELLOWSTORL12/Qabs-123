/**
 * Non-executable local migration compatibility fixture.
 *
 * This is a review artifact, not a migration runner. It contains the
 * preflight, backfill, dual-read, and rollback gates that a separately
 * approved SQLite/D1 migration would have to satisfy.
 */

export const TENANT_ROLE_MIGRATION_PLAN = Object.freeze({
  executable: false,
  sourceRoles: Object.freeze(['owner', 'manager', 'staff', 'viewer']),
  targetRoles: Object.freeze(['owner', 'manager', 'member', 'staff', 'viewer']),
  phases: Object.freeze([
    Object.freeze({
      name: 'preflight',
      requiredChecks: Object.freeze([
        'isolated backup or snapshot is verified',
        'current row counts and role distribution are recorded',
        'foreign keys, primary key, and membership indexes are inventoried',
        'unknown roles or malformed rows fail closed',
        'deployment can stop before any table swap',
      ]),
    }),
    Object.freeze({
      name: 'backfill',
      requiredChecks: Object.freeze([
        'copy rows without changing staff/viewer values',
        'write member only after the expanded constraint is active',
        'validate row counts, key uniqueness, and tenant/user references',
        'run inside one reviewed transaction or equivalent atomic boundary',
      ]),
    }),
    Object.freeze({
      name: 'dual-read',
      requiredChecks: Object.freeze([
        'read owner, manager, member, staff, and viewer',
        'map staff/viewer to member capability without changing raw selectors',
        'keep tenant scoping on every membership lookup',
        'emit no migration-only fields to sessions or API responses',
      ]),
    }),
    Object.freeze({
      name: 'rollback',
      requiredChecks: Object.freeze([
        'stop writers before rollback',
        'old schema is restored only when no member rows would be rejected',
        'otherwise restore the verified snapshot or keep the expanded constraint',
        're-run foreign-key, uniqueness, row-count, and role-distribution checks',
      ]),
    }),
  ]),
});
