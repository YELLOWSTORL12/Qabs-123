# QABS source branch inventory — 2026-11-20

Central destination: `velouraa12-design/Qabs-123` (main).
Scope: branch metadata inventory only. No source refs were deleted, rewritten, or merged by this inventory pass.

## Enumerated source repositories

| Source repository | Enumerated branches | Pagination | Migration note |
|---|---:|---|---|
| `YELLOWSTORL12/QABS-UNIFIED` | 103 | 100 + 3; cursor exhausted | 103 branch refs identified. Main/default snapshot and selected reviewed files are only partially imported; branch-specific commits remain to be compared and preserved. |
| `velouraa12-design/qabs-unified-dashboard-template` | 7 | Single page | Main snapshot exists as encoded archive chunks; archive extraction and branch review remain outstanding. |
| `velouraa12-design/Qabs` | 1 | Single page | Only main exists in the enumeration. |
| `velouraa12-design/-Qabs1.store-` | 2 | Single page | `main` and `qabs/full-platform-audit-2026-11-17`; non-default branch not yet migrated. |
| `velouraa12-design/QABS-` | 8 | Single page | Seven non-default refs in addition to main; branch comparison/import outstanding. |
| `YELLOWSTORL12/Qabs1.store` | 1 | Single page | Only main exists in the enumeration. |
| `velouraa12-design/-qwer` | 3 | Single page | main plus `fix/align-esbuild-with-vite` and `security/p0-hardening`; differences documented in `legacy-imports/repositories/qwer/MIGRATION_STATUS.md`. |

## Migration safeguards

- A branch name being inventoried does not mean its commit history or files have been migrated.
- Do not delete any source repository until all relevant refs, tags, recoverable history, and non-sensitive files have been copied and independently verified.
- Keep user/customer records, password hashes, session tokens, secrets, private keys, and unreviewed access logs out of the consolidated repository.
- Do not blindly merge experimental or security branches. Compare their file-level changes, inspect security-sensitive diffs, and run the project checks before proposing integration.
- Snapshot imports into `legacy-imports/` preserve file contents for reference but do not preserve the original Git commit graph. A true history-preserving consolidation requires Git-level mirror/fetch/push operations or an explicit GitHub repository transfer; the latter transfers repository ownership and is not the same as consolidating multiple repositories into one.
- No Cloudflare, DNS, Shopify, checkout, payment, or production resources were changed in this pass.

## Next actions

1. Compare every non-default branch in the two large private repositories against its default branch; prioritize security and integration branches.
2. Import reviewed branch-specific files into clearly named legacy branch snapshots, avoiding duplicate or sensitive customer data.
3. Recover and inspect the dashboard template archive before importing extracted contents.
4. Verify target blob hashes and update the migration manifest.
5. Only then evaluate source-repository deletion, using the user's prior explicit approval and confirming that no unique recoverable content remains.


## Priority review update — QABS-UNIFIED (2026-11-20)

Compared 11 named non-default branches against `main`. The comparison results show that these refs are ahead of main and mostly consist of additional files; they are not fast-forward merges into the central repository. No source branch has been deleted or rewritten.

| Branch | Ahead | Files changed | Initial classification |
|---|---:|---:|---|
| `security/api-postgres-rls-integration` | 12 | 65 | Security experiments, tests, reports; local-only evidence |
| `security/api-private-file-isolation` | 13 | 68 | Adds private-file experiment and local results; inspect before use |
| `security/auth-hash-concurrency` | 9 | 53 | Auth/session experiment and concurrency report |
| `security/local-login-attempt-limits` | 10 | 57 | Login throttle experiment and workflow |
| `security/remove-seeded-portal-tokens-20261115` | 198 | 227 | Broad snapshot; requires full manifest/diff review, not a simple security patch |
| `security/rls-pooling-isolation-tests` | 11 | 62 | RLS/pooling experiments and tests |
| `integration/merge-seven-repositories` | 95 | 204 | Large source aggregation snapshot |
| `integration/worker-foundation-on-latest` | 150 | 226 | Large app + Worker foundation snapshot |
| `feat/qabs-platform-foundation-20261114` | 93 | 213 | Unified UI + Worker API + D1 migrations and Arabic implementation backlog |
| `feat/qabs-complete-workspace-rebuild` | 5 | 73 | Workspace/security test additions |
| `staging/qabs-unified-preview-20261114` | 93 | 213 | Same-sized staging snapshot; must compare against feature branch before selecting |

### Findings that affect migration safety

- The security branch README explicitly classifies this repository as a non-production engineering foundation. Its tests use synthetic identities/in-memory SQLite and do not prove production authentication, database or file isolation.
- The security remediation report says PostgreSQL RLS results were local-only (58/58), with no staging/production verification; independent review and protected main were still blockers.
- The `feat/qabs-platform-foundation-20261114` README reports that archive restoration and CI passed at that branch's recorded time, but also says the apps remained separate, the UI used some local/mock data, the Express/JSON backend was temporary, and D1/R2 were not connected.
- Its Worker API README describes a limited auth foundation and explicitly requires a dedicated isolated staging D1, verified mail configuration, and a same-origin proxy. The listed migrations were not applied to remote D1; email verification delivery was not configured; auth integration was opt-in and default-disabled.
- The Arabic implementation backlog still marks major identity, tenant isolation, service workflows, multi-store commerce, subscriptions, AI billing and release acceptance as TODO/BLOCKED. Therefore these branches must not be represented as a production-ready platform.
- No customer data, password hashes, session tokens, secrets, private keys, access logs, or unreviewed archives were copied in this review pass.

### Action taken / next

This was a read-and-compare review only. No branch was merged and no application code was promoted. Next, compare the feature/staging/integration snapshots against one another, inspect the actual Worker auth and migration diffs, then select and copy only verified non-sensitive files into a clearly named branch snapshot. Preserve source branch refs until the full 103-branch triage, file/hash verification, and source-repository sign-off are complete.


## Safe snapshot import completed — 2026-11-20

Imported 12 reviewed, non-sensitive source files from `YELLOWSTORL12/QABS-UNIFIED`, branch `integration/worker-foundation-on-latest`, source commit `227fd4080a523f88076c56b1926a01db3b4f13a8`, into:

`legacy-imports/private/QABS-UNIFIED/branches/integration-worker-foundation-latest/`

Files imported:
- Worker auth/API implementation and server-side authorization helper.
- D1 schema and migrations 0001–0006 (proposals only; not applied remotely).
- Tenant/store and authorization test suites.
- Frontend Worker auth client and email-verification/password-reset page.

Destination commits:
- `409df33520f85114c202fa79b9c8c7bdc4524510` — Worker implementation + initial migrations.
- `47fdeff29d8dfaeb903999a06c8d948a5c73bc00` — remaining migrations + authorization/isolation tests.
- `550ae327cc19879380a281f87fb56be302b16a41` — frontend auth client/pages.

The files were copied as a clearly isolated historical branch snapshot, not merged into the active app. Basic secret-pattern screening found no credential-like matches in the imported set. No customer records or runtime secrets were copied. The separate auth test file was held back for a closer review because its synthetic password fixtures matched a broad secret heuristic. Migration files remain proposals; do not apply them to any D1 database without review and separate approval. This import does not prove production authentication, email delivery, or tenant isolation.

The source branch and repository remain intact. Source commit history is not preserved by this file snapshot.


## Additional source snapshot — dashboard archive audit

Reviewed `velouraa12-design/qabs-unified-dashboard-template` branch `audit/archive-recovery` (source SHA `a2caa291603232fb7ab642abb17625a806641f89`) against main. It is 24 commits ahead and contains archive-restoration, tenant-boundary, isolated-preview documentation and associated tests. Seven text files were copied to:

`legacy-imports/private/qabs-unified-dashboard-template/branches/audit-archive-recovery/`

Destination commit: `397b885bba7bffe2027df3355c6ab657ad59112d`.

The GitHub Actions workflow file was deliberately not copied because broad credential-pattern screening flagged its contents and it is not required for preserving the review findings. The imported test files refer to commerce modules not included in this seven-file snapshot; they are preserved as historical test sources, not claimed runnable in the destination. The branch's large Shopify theme asset snapshot and encoded binary assets remain unreviewed and are not promoted or deployed. No Shopify theme, checkout, production Worker, DNS, or customer data was changed.


## Additional auth / request-idempotency snapshot

Reviewed `YELLOWSTORL12/QABS-UNIFIED` branch `fix/auth-signup-idempotency-hardening` against `feat/auth-staging-db-foundation-20261115`. The comparison exposed focused changes in Worker auth, request idempotency, request tests, and the auth-only entrypoint. Six non-sensitive text files were imported under:

`legacy-imports/private/QABS-UNIFIED/branches/fix-auth-signup-idempotency-hardening/`

Source commit: branch tip for `fix/auth-signup-idempotency-hardening`. Destination commit: `de5d0294b72ed82eab24b00bf12438aa3ff98012`.

The Worker configuration file was not imported because it contains a concrete D1 database identifier and environment routing details; this snapshot must not be treated as a deployment instruction. The source branch itself describes an isolated staging auth entrypoint and allowlist, not the full application API. The migration adds an idempotency key and unique tenant-scoped index but has not been applied to any database. No code was merged into the active app and no external resources were changed.


## Additional security regression evidence snapshot

Reviewed `YELLOWSTORL12/QABS-UNIFIED` branch `security/phase2-script-threat-regressions` (14 commits ahead of main). Imported six text files documenting synthetic tenant-boundary tests, a security remediation review, and independent-review requirements into:

`legacy-imports/private/QABS-UNIFIED/branches/security-phase2-script-threat-regressions/`

Destination commit: `b342525d461da0c0d1d7bf0b913d00cbdebf09af`.

Important: the branch explicitly labels its supplied master script as intentionally vulnerable and blocked. That executable script and local-result JSON were deliberately excluded; they were not run. Imported test files are synthetic experiments and not production authorization code. The report calls for independent human review and says local green tests do not constitute remediation. No database, Worker, production resource, or customer data was touched.


## Medusa dependency and global-admin boundary experiment snapshot

Reviewed source branch `YELLOWSTORL12/QABS-UNIFIED` / `security/medusa-dependency-audit-gate` (5 commits ahead of main). Three reviewed documentation files were imported into:

`legacy-imports/private/QABS-UNIFIED/branches/security-medusa-dependency-audit-gate/`

Files: `experiments/medusa-adapter/README.md`, `experiments/medusa-adapter/DEPENDENCY-SECURITY-REPORT.md`, and `experiments/medusa-adapter/GLOBAL-ADMIN-BOUNDARY.md`.

Destination commits: `d9c2a8c8d9fb2e6b170dae4f6c8423269e3e3a20`, `8f41576a859aefac96e5d33f89ddfca117f0eb9b`, and `8a783cb40e3e4b802f059c4bf1d4916d257ede34`.

The source reports 14 affected package entries in a dated local npm audit (5 low, 9 moderate), and records that two global Medusa administrators could each see both synthetic draft products. This is not proof of a Medusa vulnerability, nor merchant-role testing. The tenant-facing catalog entrypoint remains a deny-by-default stub; no tenant isolation, production integration, or engine selection is established. Only the three review documents were imported; experiment code, workflows, local result fixtures, and dependency manifests were not imported in this batch. No dependencies were installed, no scripts were run, and no production, Shopify, Cloudflare, DNS, payment, or customer data was touched.


## PostgreSQL RLS and independent-review evidence snapshot

Reviewed source branch `YELLOWSTORL12/QABS-UNIFIED/security/postgres-rls-review` (9 commits ahead of main). Imported four documentation files under `legacy-imports/private/QABS-UNIFIED/branches/security-postgres-rls-review/`: `reports/DATABASE-ISOLATION-REPORT.md`, `reports/SECURITY-REMEDIATION-REPORT.md`, `reports/INDEPENDENT-REVIEW-REQUIREMENTS.md`, and `experiments/postgres-rls/README.md`.

Destination commits: `46048043d143e621a6e6204a080819d14d55b0dd`, `a2c60a12311e14f15f09e0a99d2bb3329083a1ab`, `3b16572d0644669198803a59406a19b2a4867d40`, and `3bc932c2bd068699107e693f98cd20e68f497f0e`.

The source reports 58/58 local synthetic PostgreSQL RLS checks passing across five resource tables. It explicitly says this does not establish API integration, pooling/proxy identity, production staging, file-byte isolation, superuser protection, or secure credential routing. The old SQLite/file experiment remains unresolved; independent human review and protected main were still blockers. Only documentation was imported; executable RLS harness, local results, dependencies and workflows were not imported or run. No database, production service, customer data or cloud resource was changed.


## Tenant collision and connection-pooling evidence snapshot

Reviewed source branch `YELLOWSTORL12/QABS-UNIFIED/security/synthetic-collision-regression-20261107` (13 commits ahead of main). Imported two text reports under `legacy-imports/private/QABS-UNIFIED/branches/security-synthetic-collision-regression/`: `experiments/api-postgres-rls/COLLISION-REGRESSION.md` and `reports/POOLING-ISOLATION-REPORT.md`.

Destination commits: `6549be8bc155bc36e8672b3318794e33f8cd3b80` and `539c8637c1280373a5ee43423a202373098efae2`.

Source evidence reports 34/34 synthetic product-collision checks and 81 local PostgreSQL checks passing. The pooling report explicitly states that session-scoped mutable settings can persist across pooled connection checkouts; it does not solve cross-tenant pool routing, credential selection/revocation, transaction pooling, real API integration, file-byte protection, or production deployment. Only the two review documents were imported; executable harnesses and local result JSON were not run or imported. No production database, Cloudflare, Shopify, payment, DNS, or customer data was touched.
