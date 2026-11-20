# PostgreSQL RLS experiment — local and synthetic only

A fresh temporary PostgreSQL cluster runs on 127.0.0.1 with random passwords and synthetic rows, then stops and removes only its own temporary directory. It tests direct SQL for products, orders, customers, file metadata and reports. A separate login per tenant maps `session_user` through a protected table; RLS is enabled and forced with `USING` and `WITH CHECK`. Tenant roles cannot read the map, change roles, create roles or bypass RLS. An unmapped role fails closed. The harness also demonstrates that a superuser bypasses RLS.

## Repeat locally

Use a disposable dependency directory, with Node 22+ and the PostgreSQL binaries supported by `embedded-postgres` for the platform. It needs network access for installation; no real database or credentials should be supplied. The successful local run used Node 24.14.1, `pg@8.23.1`, `embedded-postgres@18.6.0-beta.19`, and PostgreSQL 18.6. Example:

```sh
mkdir -p /tmp/qabs-rls-deps
npm install --prefix /tmp/qabs-rls-deps --no-save --ignore-scripts pg@8.23.1 embedded-postgres@18.6.0-beta.19
QABS_POC_DEPENDENCY_ROOT=/tmp/qabs-rls-deps node experiments/postgres-rls/run.mjs
```

The run requires a non-root OS user. If binary setup fails, treat this as setup failure rather than a product defect. The POC uses `autoRehydrateSymlinks`; preserve the exact dependency environment for reproducible results. The default CI workflow does **not** run this POC.

## Security scope and limits

These policies protect the listed synthetic tables only from the unprivileged tenant logins tested. Direct admin/superuser access bypasses RLS. Per-tenant database credentials and secure credential routing are assumptions: a shared login, freely mutable tenant context, a compromised role, a superuser, owner privileges, unreviewed migrations or SQL functions can invalidate isolation. There is no API/auth integration, production database, pooling model, performance test, Cloudflare staging, object storage, malware inspection or independently secured file bytes. The `files` table contains metadata, not object contents. The prior SQLite/file experiment remains local-only and its direct-DB/file access risk remains unresolved. RLS is a candidate, not an accepted architecture or complete mitigation.
