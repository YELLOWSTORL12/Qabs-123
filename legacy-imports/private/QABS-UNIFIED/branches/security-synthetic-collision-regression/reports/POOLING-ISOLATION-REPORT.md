# PostgreSQL tenant isolation — local continuation

## Scope and evidence
- Base: `security/postgres-rls-review` at `f278536732528486115331a980a5c623e48a4c16`; this is a dependent, unmerged experiment, not the original QABS source.
- Environment: disposable localhost PostgreSQL 18.6, separate tenant logins, protected `session_user` mapping, forced RLS, synthetic rows only. Result: 81 PASS, 0 FAIL; full case list is `local-results-pooling.json`. No Cloudflare or production connections were used.
- Expanded the existing direct SQL matrix to generic inventory and staff tables; tested a JOIN and a subquery, plus reuse of a one-connection pool after transaction commit and rollback, and separate per-tenant pools.
- Demonstrated the hazard that session-scoped mutable settings persist across checkouts. Transaction-local settings disappear after commit/rollback in this harness, while tenant identity is bound to the login, not to those settings.

## Limitations and blockers
- A session variable that callers can set must not be trusted as tenant identity. This experiment uses distinct credentials per tenant and does not solve trusted selection, secure distribution, revocation, scaling, transaction pooling, proxies, or cross-tenant pool routing. The pool tests do not simulate sharing one authenticated connection across tenants.
- `staff` and `inventory` are generic synthetic tables, not a staff role model or real inventory workflow. File tests cover metadata only; actual object bytes and signed URLs are not protected by PostgreSQL RLS. JOIN/subquery cases are illustrative, not exhaustive.
- No API-to-PostgreSQL integration, jobs, independent staging, performance, backup access controls, or production deployment has been tested. Direct SQLite and filesystem access in the earlier experiment remain open blockers. Administrative/superuser bypass remains possible.
- Main protection is saved but GitHub labels it **Not enforced** on the private repository under its current organization plan. Independent human review is still required. PRs 1–4 remain unmerged. Do not treat this result as deployment authorization or complete isolation.

## Reproduction
Follow `experiments/postgres-rls/README.md`; execute this branch's `run.mjs` with pinned, isolated `pg@8.23.1` and `embedded-postgres@18.6.0-beta.19`. This harness creates and removes only its own temporary synthetic database cluster. Default CI does not run this test. Report setup failures separately from product failures.
