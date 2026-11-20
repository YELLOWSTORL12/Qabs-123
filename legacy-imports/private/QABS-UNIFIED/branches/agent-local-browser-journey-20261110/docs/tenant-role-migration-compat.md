# Tenant role migration compatibility

Status: **local, non-executable review artifact only**. This document does not
connect to D1, SQLite production data, Cloudflare, a session-backed deployment,
or any external provider. The companion fixture is data-only and has no
migration runner.

## Compatibility target

The local target constraint accepts:

```text
owner, manager, member, staff, viewer
```

`member` is the canonical role. `staff` and `viewer` remain accepted legacy
values so existing rows and selectors do not change behavior. The permissions
mapper normalizes both legacy values to the member capability, while explicit
legacy selectors continue to distinguish `staff` from `viewer`.

## Required sequence before any deployment

### 1. Preflight — read-only and fail-closed

- Take and verify an isolated backup or snapshot.
- Record the membership row count, role distribution, primary-key uniqueness,
  foreign-key relationships, and existing indexes.
- Reject the plan if any role is outside `owner`, `manager`, `staff`, or
  `viewer`, or if user/tenant references are invalid.
- Verify that the application and migration can stop before a table swap.
- Record a rollback owner, validation output, and a bounded maintenance window.

No preflight result authorizes a production write by itself.

### 2. Backfill / schema expansion — no implicit alias rewrite

Use a separately reviewed transactionally rebuilt table, or an equivalent
atomic schema operation, whose constraint includes `member`. Copy existing
rows without rewriting `staff` or `viewer`; canonicalization of legacy rows is
not required for compatibility and must not silently change selector behavior.

If a controlled backfill intentionally creates `member` rows, it must validate
foreign keys, `(user_id, tenant_id)` uniqueness, row counts, and role
distribution before the table swap. A failed copy must leave the original table
usable and must not partially publish the replacement.

### 3. Dual-read / controlled write

During rollout, readers accept all five values and apply the existing mapper:
`staff` and `viewer` provide the member capability, but raw legacy selectors
remain distinct. Every lookup remains scoped by `user_id` and `tenant_id`.

Writers may emit `member` only after the expanded constraint is active on the
target database. Session projections should expose only the existing user and
membership contract; migration bookkeeping must not become session or API
metadata.

### 4. Rollback

Stop writers before rollback. An old constraint can be restored only if no
`member` rows would be rejected. If member rows exist, either restore the
verified pre-migration snapshot or keep the expanded constraint while rolling
back application code to the dual-read path. Re-run foreign-key, uniqueness,
row-count, and role-distribution checks after either path.

Rollback is not safe by merely redeploying the old schema text after member
writes have occurred.

## Local evidence

`tests/contracts/fixtures/tenant-role-migration-plan.mjs` is a frozen,
non-executable plan fixture. `tests/contracts/schema-roles-migration-compat.test.mjs`
checks the phase order and fail-closed invariants, and separately verifies that
the local schema and role mapper contain the canonical and legacy values.

This artifact documents what must be reviewed; it does not claim that a
production migration, durable dual-write, or rollback has been executed.
