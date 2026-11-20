# QABS branch comparison audit — 2026-11-20

Destination: `velouraa12-design/Qabs-123` (main).
Scope: compare every non-default source branch with its own source repository's `main`. This is a ref/diff inventory pass, **not** a claim that branch file contents or Git history have been imported.

## Inventory reconciliation

The source inventory lists 7 repositories and 125 branch refs in total:
- `YELLOWSTORL12/QABS-UNIFIED`: 103 refs (102 non-default)
- `velouraa12-design/qabs-unified-dashboard-template`: 7 refs (6 non-default)
- `velouraa12-design/Qabs`: 1 ref (0 non-default)
- `velouraa12-design/-Qabs1.store-`: 2 refs (1 non-default)
- `velouraa12-design/QABS-`: 8 refs (7 non-default)
- `YELLOWSTORL12/Qabs1.store`: 1 ref (0 non-default)
- `velouraa12-design/-qwer`: 3 refs (2 non-default)

Total: 125 refs; 7 default `main` refs; 118 non-default refs.

## Comparison results

All 118 non-default refs were compared against their respective source `main`:
- QABS-UNIFIED: all 102 non-default refs compared; all are ahead of its README-only main snapshot. The comparisons show widely varying change sets (from a few files to over 200 files). Several branches are broad platform snapshots, not small isolated patches.
- qabs-unified-dashboard-template: 6 non-default refs compared; all ahead. Archive/theme branches include large asset sets and require separate archive/security review.
- -Qabs1.store-: its audit branch is 1 commit behind main, with 0 commits ahead and 0 changed files in the comparison; no unique branch delta to import.
- QABS-: 7 non-default refs compared: 3 ahead-only, 3 diverged, and 1 large ahead-only snapshot. Diverged branches must not be auto-merged.
- -qwer: 2 non-default refs compared; both diverged from main, including a security branch with substantial deletions. Requires file-level review.
- Qabs and Qabs1.store each have only main; no non-default branches to compare.

## Important findings

1. Branch comparisons are not migrations. No source branch or repository was modified, deleted, or rewritten by this audit.
2. The QABS-UNIFIED main branch is a README-only baseline. Its feature/security branches are independent histories relative to that baseline; a high ahead count does not mean a clean fast-forward into Qabs-123.
3. Some branches are large snapshots (over 200 changed files) and contain auth, tenant, storage, payment, staging, workflow, or database-related code. They must be reviewed for secrets, customer data, test fixtures, deployment triggers, schema compatibility, and security regressions before copying.
4. QABS- has diverged branches. The -qwer branches are also diverged. Neither group is safe for automatic merge.
5. The dashboard-template theme/archive branches remain separate from the application and are not promoted into the active storefront or deployed.
6. Existing isolated snapshot imports previously recorded in the migration inventory were removed from the current main tree at the user's request. This audit does not restore them.

## Current migration state

- Branch refs inventoried: 125 / 125.
- Non-default refs compared to their own main: 118 / 118.
- Source content imported after the comparison pass: 4 reviewed documentation files from `YELLOWSTORL12/QABS-UNIFIED` branch `agent/rc-blocker-runbook-20261109`.
- Source histories preserved in Qabs-123: 0 new histories; the four files are content snapshots and do not transfer Git object graphs.
- Source repositories/branches deleted: 0.
- Production, Shopify, Cloudflare, DNS, checkout, and payment resources changed: 0.

## Completed safe snapshot batch

Copied and verified these four non-sensitive documentation files under `legacy-imports/private/YELLOWSTORL12__QABS-UNIFIED/branches/agent-rc-blocker-runbook-20261109/docs/`:
- `admin-rbac-local-review.md`
- `rc-blocker-runbook-local.md`
- `rc-gate-audit-53-74-final-local.md`
- `subscription-admin-rc-gate-matrix-local.md`

The two accompanying `.mjs` tests were not copied because they import source-only runtime modules not included in this snapshot. The documents explicitly describe local-only evidence and keep RC blocked; they are archived as reference material, not promoted as product behavior. All four destination files were fetched back from `main` and byte lengths matched the source fetches.

## Next safe phase

Perform file-level triage of unique branch deltas, prioritizing small, self-contained, non-sensitive documentation and code changes. Inspect every changed file before copying. Keep source branches intact. For any candidate affecting auth, tenant isolation, payment, migrations, CI workflows, secrets, or production configuration, require independent tests and a separate review before proposing integration. Do not rewrite history or delete source refs.
