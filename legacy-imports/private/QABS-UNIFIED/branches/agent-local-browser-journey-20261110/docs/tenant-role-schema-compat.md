# Tenant role schema compatibility

Status: local schema and synthetic fixture only. No D1, Cloudflare, production, session-backed deployment, or migration was run.

## Local contract

The staging schema accepts the canonical roles `owner`, `manager`, and `member`, while retaining the legacy `staff` and `viewer` values. `packages/permissions/index.mjs` maps `staff` and `viewer` to the canonical `member` capability without treating either legacy selector as the other selector.

The local regression covers:

- read and write of a canonical `member` membership;
- continued read compatibility for `staff` and `viewer`;
- synthetic session lookup followed by tenant-scoped membership loading;
- rejection of an unknown role by the schema constraint; and
- denial when a principal loaded for one tenant is used for another tenant.

## Required migration gate

An already-created SQLite/D1 `memberships` table keeps its original `CHECK` constraint. The local schema edit therefore does **not** make an existing deployed table accept `member`. Before any deployment, owners must choose and review a controlled migration (for example, a transactionally rebuilt table with the expanded constraint, foreign keys/indexes, and a validated copy of existing rows) or an explicitly approved compatibility strategy.

That migration is intentionally not implemented or executed here. Until it is separately reviewed and exercised against an isolated database backup, callers must treat canonical `member` writes as a pre-RC gate rather than a production guarantee.
