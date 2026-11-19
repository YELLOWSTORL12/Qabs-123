# Cloudflare Source Capture Status — 2026-11-20

All actions recorded here are read-only Cloudflare capture or GitHub commits to the private migration branch. No live Cloudflare resource was changed.

## Worker source captured
22 of 23 inventoried Worker scripts have source files captured under:
`infrastructure/cloudflare/workers/<worker-name>/`

- Captured Worker folders: 22
- Captured source files: 306
- Missing/empty source endpoint: `lingering-disk-d349` (script GET returned an empty body; settings were readable)
- Captures are raw module snapshots, not yet proven to build or run together as one application.
- Some folders are historical, reference, preview, recovered, or acceptance variants and must not all be combined blindly.
- Common private-key/token patterns were scanned before capture. This pattern scan is not a guarantee; run GitHub secret scanning and manual review before merging.

## Worker settings
Compatibility dates and binding names/types were recorded in:
`infrastructure/cloudflare/inventory/2026-11-20-resource-inventory.md`

The inventory intentionally excludes all secret values. It records service dependencies, D1 identifiers, R2 bucket names, and binding names only.

## Pages inventory
Five Pages projects were observed:
- qabs-phase1-preview — connected to `velouraa12-design/Qabs-123`; `npm run build`, output `dist`, production deployments disabled.
- qabs-workspace-reference-preview
- qabs-123-demo
- qabs-services-complete
- qabs-cloudflare-api

Only qabs-phase1-preview is explicitly linked to the canonical GitHub repository. The other four Pages projects' source extraction endpoint returned HTTP 405; their deployment artifacts have not been recovered. Their domains/projects must be preserved until reviewed.

## D1 schema capture
Table DDL only (no rows/customer data) is captured for seven databases:
- qabs-stores-db — 58 tables, split into four SQL files.
- qabs-auth-staging-20261115 — 18 tables.
- qabs-forms-db — 3 tables.
- qabs-partnerships-preview-db-20261113 — 8 tables.
- qabs-reference-public-db — 9 tables.
- qabs-digital-portal-staging-db — 45 tables, split into three SQL files.
- qabs-stores-acceptance-preview — 37 tables, split into two SQL files.

Schema files live under `infrastructure/cloudflare/d1/`. These captures contain table definitions from sqlite_master only. Index definitions, triggers, views, and migration ordering have not yet been captured. Live database data has not been exported.

## Remaining D1 schema captures
- qabs-recovered-commerce-staging-20261110 — 58 tables; DDL exactly matches qabs-stores-db.
- qabs-recovered-dashboard-staging-20261110 — 45 tables; DDL exactly matches qabs-digital-portal-staging-db.
- qabs-commerce-tenant-isolation-preview-20261107 — 58 tables; DDL exactly matches qabs-stores-db.
- home- — 0 user tables reported by sqlite_master.

The matching DDL databases are documented as schema-equivalent to the captured canonical SQL rather than duplicating the same DDL. Their live data remains separate and has not been migrated.

## Additional D1 schema captures completed
- qabs-isolated-staging-db-20261110 — 18 tables.
- qabs-backup-restore-synthetic-20261107 — 2 tables.
- qabs-commerce-reference-preview-db — 47 tables, split into three SQL files.
- qabs-services-preview — 39 tables, split into two SQL files.

The API's `num_tables` summary was misleading for these databases; schema was queried read-only from sqlite_master. Do not delete or assume empty any D1 database based on summary counts.

## R2 / KV
- Six R2 buckets were inventoried by name; no objects or private backups were copied.
- Three KV namespaces were inventoried by name and ID; no KV values were copied.
- R2 object listings, lifecycle/CORS settings, and KV consumer/key schemas remain to be documented.

## Not yet captured
- Worker routes, custom domains, complete service-binding dependency graph, and deployment settings in versioned manifests.
- Pages deployment artifact recovery for the four projects not linked to GitHub.
- D1 indexes/triggers/views and migration ordering for all databases.
- Remaining D1 schemas listed above.
- R2 object metadata and configuration; no private object content should be committed.
- A unified Pages application has not been built, tested, or deployed yet.

## Safety / status
- No Cloudflare Workers, Pages projects, D1 databases, KV namespaces, R2 buckets, routes, domains, or DNS records were modified or deleted.
- No production deployment or routing cutover occurred.
- No customer data, live D1 rows, KV values, R2 object bodies, or secret values were copied.
- Do not retire any resource until its source, bindings, consumers, data-retention requirements, replacement, acceptance tests, and rollback are verified.
