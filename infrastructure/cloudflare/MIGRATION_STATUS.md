# QABS Cloudflare → GitHub migration status

Date: 2026-11-20  
Canonical repository: `velouraa12-design/Qabs-123` (confirmed Private)  
Migration branch: `migration/cloudflare-source-of-truth-20261120`  
Preview hostname: `preview.qabs1.store`

## Completed in GitHub
- Added a controlled migration register.
- Captured 322 source modules from 22 of 23 Worker scripts. Four modules initially flagged by a broad pattern scan were manually reviewed; the hits were password-settings route/field names rather than credential values, and the modules were committed after a second high-confidence secret scan.
- Captured sanitized Pages configuration for all five Pages projects.
- Captured sanitized Worker compatibility dates and binding metadata for 23 Workers.
- Captured metadata for 15 D1 databases, six R2 buckets, and three KV namespaces.
- Captured three custom-domain mappings and eight Worker route mappings for `qabs1.store`.
- Captured schema-only SQL snapshots for all 15 D1 databases: no row data was exported.

## Data services preserved
The D1 schema snapshots contain SQL object definitions only. Live D1 rows, KV values, and R2 objects remain in Cloudflare. Secrets remain in Cloudflare secret bindings and were not copied to GitHub. Some D1 API metadata reported `num_tables=0` despite `sqlite_master` returning live schema objects; do not infer emptiness from the metadata field.

## Current Cloudflare topology (not yet consolidated)
- Pages projects: 5. `qabs-phase1-preview` is connected to the canonical repository; production deployments are disabled. Four other Pages projects remain and need source/traffic dependency review.
- Worker scripts: 23.
- D1 databases: 15.
- R2 buckets: 6.
- KV namespaces: 3.
- Custom domains: `portal.qabs1.store` → `qabs-stores`; `test.qabs1.store` → `qabs-commerce-tenant-isolation-preview-20261107`; `preview.qabs1.store` → `qabs-123-preview-c31cc600`.
- Eight Worker routes remain configured across `portal.qabs1.store` and `staging.qabs1.store`.

## Not completed
- Independent repository-wide secret scanning and manual review of the four recently added settings modules.
- Source-level reconciliation between duplicate/recovered Worker versions and the canonical app.
- Unified Pages Functions/API implementation and removal of service-binding dependencies.
- Build, unit, integration, security, and tenant-isolation test suites against the consolidated app.
- Cutover plan for the preview hostname and rollback validation.
- Retirement of old Cloudflare projects/Workers (intentionally not started).

## Safety status
No Cloudflare resources, D1 data, KV values, R2 objects, secrets, DNS records, custom domains, or deployments were modified during this capture. No production deployment was performed. Do not delete or repoint resources until all dependencies are proven migrated and the preview cutover passes.
