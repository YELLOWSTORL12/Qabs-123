# QABS branch comparison audit — 2026-11-20

Destination: `velouraa12-design/Qabs-123` (main).
Scope: compare every non-default source branch with its own source repository's `main`. This is a ref/diff inventory pass, **not** a claim that branch file contents or Git history have been imported.

## Inventory reconciliation

The source inventory lists 7 repositories and 125 branch refs in total:
- `YELLOWSTORL12/QABS-UNIFIED`: 103 refs (102 non-default)
- `velouraa12-design/qabs-unified-dashboard-template`: 7 refs (6 non-default)
- `velouraa12-design/Qabs`: 1 ref (0 non-default)
- `velouraa12-design/-Qabs1.store-`: 2 refs (1 non-default)
- `YELLOWSTORL12/Qabs1.store`: 1 ref (0 non-default)
- `velouraa12-design/QABS-`: 8 refs (7 non-default)
- `velouraa12-design/-qwer`: 3 refs (2 non-default)

Total: 125 refs; 7 default `main` refs; 118 non-default refs.

## Comparison results

All 118 non-default refs were compared against their respective source `main`:
- QABS-UNIFIED: all 102 non-default refs compared; all are ahead of its README-only main snapshot. Comparisons show widely varying change sets. Even branches with 8–9 commits can contain 39–79 changed files because they include the same broad baseline. Several branches are platform snapshots, not small isolated patches.
- qabs-unified-dashboard-template: 6 non-default refs compared; all ahead. Archive/theme branches include large asset sets and require separate archive/security review.
- -Qabs1.store-: its audit branch is 1 commit behind main, with 0 commits ahead and 0 changed files in the comparison; no unique branch delta to import.
- QABS-: 7 non-default refs compared: 4 ahead-only (one large snapshot), and 3 diverged. Diverged branches must not be auto-merged.
- -qwer: 2 non-default refs compared; both diverged from main, including a security branch with substantial deletions. Requires file-level review.
- Qabs and Qabs1.store each have only main; no non-default branches to compare.

## Important findings

1. Branch comparisons are not migrations. No source branch or repository was modified, deleted, or rewritten by this audit.
2. The QABS-UNIFIED main branch is a README-only baseline. Its feature/security branches are independent histories relative to that baseline; a high ahead count does not mean a clean fast-forward into Qabs-123.
3. Small-looking branch names are not reliable evidence of small diffs. Recent spot checks:
   - `agent/audit-failure-no-retry-20261109`: 51 commits ahead, 107 changed files.
   - `agent/audit-ownkeys-failclosed-20261109`: 9 commits ahead, 79 changed files, including CI/workflow, migration experiment, policy and package files.
   - `audit/restored-commerce-isolation-tests`: 8 commits ahead, 39 changed files, including Shopify-linked financial test fixtures and commerce/formation isolation experiments.
   - `agent/document-metadata-contract-20261109`: 52 commits ahead and a broad app/staging/docs/services baseline.
   - `agent/uuid-ttl-contract-fix-20261109`: 56 commits ahead and a broad baseline.
   - `fix/formation-server-record-identity`: 152 commits ahead with a large app snapshot.
   These are not safe to cherry-pick or bulk-copy based on branch names alone.
4. Some branches contain auth, tenant, storage, payment, migrations, CI workflows, staging and database code. They require file-level review for secrets, customer data, synthetic fixtures, deployment triggers, schema compatibility and security regressions.
5. QABS- has diverged branches. The -qwer branches are also diverged. Neither group is safe for automatic merge.
6. Dashboard-template theme/archive branches remain separate from the application and are not promoted into the active storefront or deployed.

## Corrected migration state (verified 2026-11-20)

- Branch refs inventoried: 125 / 125.
- Non-default refs compared to their own main: 118 / 118.
- Six reference-only documents currently exist under `legacy-imports/reviewed-source/YELLOWSTORL12-QABS-UNIFIED/`: `admin-rbac-local-review.md`, `subscription-admin-rc-gate-matrix-local.md`, `rc-blocker-runbook-local.md`, `rc-gate-audit-53-74-final-local.md`, `project-integration-map-source-evidence.md`, and `durable-audit-contract-local-source-evidence.md`. The directory also contains `IMPORT_PROVENANCE.md`.
- The four earlier copies under `legacy-imports/private/` were removed from the current main tree at the user's request. The six reviewed-source documents are separate, review-only copies and remain in place.
- No source branch history was imported; no source repository or source branch was deleted.
- No runtime code, CI workflow, production, Shopify, Cloudflare configuration, DNS, checkout, payment, or customer data was changed by this branch-triage pass.

## Cloudflare preview verification (read-only, 2026-11-20)

The Pages project `qabs-phase1-preview` is connected to `velouraa12-design/Qabs-123`, builds with `npm run build` into `dist`, and has production deployments disabled. Preview deployments are restricted to two configured branches: `offline/local-data-backup-20261119` and `preview/qabs-unified-consolidated-20261120`. The latest listed deployment, commit `083776bca682a2b7eaff8a8d75627be6e0e2dd9e` on `claude/branch-triage-plan-20261120`, is skipped with reason `branch_config`; it is not a successful preview. No deployment was triggered or configuration changed.

## Next safe phase

Continue file-level triage of unique branch deltas. Prioritize small, self-contained, non-sensitive documentation and code changes, but inspect every changed file and its dependencies. For auth, tenant isolation, payment, migrations, CI workflows, secrets or production configuration, require independent tests and separate review before proposing integration. Keep source branches intact. Do not rewrite history or delete source refs.
