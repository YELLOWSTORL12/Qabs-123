# QABS repository consolidation index

Canonical destination: `velouraa12-design/Qabs-123`
Visibility: **Private** (verified 2026-11-20).
Default branch: `main`.

The existing root application is preserved. Imported source snapshots are stored under `legacy-imports/`; infrastructure source captures are stored under `infrastructure/cloudflare/workers/`.

## Public source repositories — default-branch snapshots

Four public repositories were imported into `legacy-imports/` with 188 files verified by Git blob SHA. The source repositories remain unchanged:
- `velouraa12-design/-Qabs1.store-`
- `velouraa12-design/Qabs`
- `velouraa12-design/QABS-`
- `YELLOWSTORL12/Qabs1.store`

The exact non-default branch pointers for these four repositories are recorded in `legacy-imports/public/PUBLIC_BRANCH_INVENTORY.json`. The inventory is not a copy of their branch contents or Git history.

## Private source repositories — safe snapshots and inventory

- `velouraa12-design/qabs-unified-dashboard-template`: copied the `main` snapshot (32 files: README, 30 encoded archive chunks and restore script) under `legacy-imports/private/qabs-unified-dashboard-template/main/`. The archive remains encoded and has not been executed or extracted.
- `YELLOWSTORL12/QABS-UNIFIED`: copied the `main` README only; its default branch contained no application source files.
- Exact private branch names and commit SHAs are recorded in `legacy-imports/private/PRIVATE_BRANCH_INVENTORY.json` (103 branches for QABS-UNIFIED and 7 for qabs-unified-dashboard-template).

Private non-default branch contents and Git histories have **not** been copied wholesale. Selected reviewed files from several branches have been archived under `legacy-imports/private/QABS-UNIFIED/branches/`; each import is documented in `legacy-imports/BRANCH_MIGRATION_INVENTORY_2026-11-20.md`. This is a selective file snapshot, not a complete branch or Git-history backup. Remaining branches still require branch-by-branch review.

## Cloudflare source capture

The `infrastructure/cloudflare/workers/` directory contains captured Worker source snapshots and a migration register. Secret values, production environment files, customer data, and live database exports must remain outside Git. Runtime services and bindings are preserved until an independently tested cutover is approved.

## Validation and deployment

- CI on `main` includes TypeScript/lint, automated unit tests, build, and a limited secret-pattern scan.
- A Pages preview deployment is available at `https://qabs-phase1-preview.pages.dev`; its latest unique deployment URL is recorded in the deployment history.
- Cloudflare Pages production deployments remain disabled.
- `preview.qabs1.store` still uses its existing Worker route; it has not been repointed to Pages.
- The Shopify store, checkout, payment providers, DNS and live customer data were not changed.

## Remaining work and deletion gate

1. Continue reviewing/importing remaining private non-default branch contents and decide whether full Git histories are required.
2. Finish an evidence-based security and integration review before selecting one deployable runtime architecture.
3. Confirm the Pages preview is acceptable, then separately approve any custom-domain route cutover.
4. Verify data backup and restoration before any runtime retirement.
5. Do **not** delete source repositories or legacy Cloudflare resources until all content is verified and explicit deletion approval is obtained.

No source repository has been deleted.
