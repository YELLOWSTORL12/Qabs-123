# Database isolation

## Local evidence
Fresh temporary PostgreSQL 18.6 instance on loopback; synthetic users A and B use separate login roles with NOINHERIT, NOSUPERUSER and NOBYPASSRLS. A protected mapping derives tenant from `session_user`; RLS `USING` and `WITH CHECK` are enabled and forced on products, orders, customers, files metadata and reports. The owner is a separate NOLOGIN role. The local harness checks unfiltered direct SQL, same/other tenant reads, attempted foreign inserts/updates/deletes, tenant ID changes, forged session variable, `SET ROLE`, session authorization, role creation, mapping access, TRUNCATE, RLS disable, unmapped login, unfiltered update/delete and owner/superuser behavior. Result: 58/58 passed, 0 failed, with individual cases in `../experiments/postgres-rls/local-results-20261106.json`.

## Boundaries
This covers only listed synthetic tables. File metadata is not file-byte access. A superuser can bypass RLS (demonstrated); leaked tenant credentials can access that tenant; table ownership, security-definer functions, migrations and role grants need independent review. Shared service credentials and caller-set tenant variables are insufficient to establish DB identity. Pooling/proxy identity, revocation, backup, tenant provisioning, scale, cost and cloud network isolation are not tested. No production DB or application is integrated. Prior SQLite and filesystem direct access remain unresolved.

## Required next steps
Select and threat-model a database identity architecture; test deployment-specific roles and functions using a genuinely isolated staging stack, and protect real object bytes using independent tenant-authorized access. Establish controls against privileged misuse, access to backups and recovery. Obtain independent human review before adoption.
