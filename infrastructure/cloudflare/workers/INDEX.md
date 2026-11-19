# Cloudflare Worker source snapshot index

Captured from the connected Cloudflare account on 2026-11-20.

## Capture result
- Cloudflare Worker scripts in account: **23**.
- Worker scripts with a retrievable multipart module bundle: **22**.
- Worker source files committed in this snapshot: **318**.
- Four source modules were deliberately withheld after conservative credential-pattern matches; see below.
- `lingering-disk-d349` returned an empty script body (0 bytes), so there was no source bundle to capture.

## Withheld for manual security review
These files were not committed because the scan found possible inline secret assignments. This does not prove they contain live credentials; it means they must be reviewed and redacted before inclusion.
- `qabs-commerce-reference-preview/settings-api.mjs`
- `qabs-recovered-dashboard-staging-20261110/dashboard/settings-api.mjs`
- `qabs-services-preview/settings-api.mjs`
- `qabs-stores-acceptance-preview/settings-api.mjs`

## Captured Worker folders
- `qabs-123-preview-c31cc600/`
- `qabs-auth-staging-20261115/`
- `qabs-commerce-reference-preview/`
- `qabs-commerce-tenant-isolation-preview-20261107/`
- `qabs-company-formation-page/`
- `qabs-digital-portal-staging/`
- `qabs-engineering-isolated-preview/`
- `qabs-forms/`
- `qabs-isolated-staging-worker-staging/`
- `qabs-nine-portals-preview/`
- `qabs-partnerships-preview-20261113/`
- `qabs-portal-home-20261111/`
- `qabs-preview-router-backup-20261115/`
- `qabs-recovered-commerce-staging-20261110/`
- `qabs-recovered-dashboard-staging-20261110/`
- `qabs-recovered-formation-staging-20261110/`
- `qabs-reference-public/`
- `qabs-services-preview/`
- `qabs-stores/`
- `qabs-stores-acceptance-preview/`
- `qabs-unified-workspace-staging/`
- `qabs-unified-workspace-staging-v2/`

## Data and configuration
- Sanitized Pages project settings, Worker compatibility dates and binding names/types, D1 identifiers, R2 bucket names, KV namespace identifiers, routes, and custom-domain mappings are in `../inventory/`.
- Fifteen D1 schema-only snapshots (tables, indexes, triggers) are in `../d1/live-schema-snapshots/`.
- No customer rows, KV values, R2 objects, API keys, OAuth secrets, or production environment files were copied.

## Important limitations
- These are source snapshots from deployed Workers, not proof that the modules are the newest source of truth or can be combined into one app without changes.
- The source has not yet passed a unified build, automated secret scan, D1 migration test, end-to-end test, or tenant-isolation test.
- A single Pages project cannot replace existing service bindings and data services until their responsibilities are integrated into Pages Functions or another explicitly approved architecture.
- Do not deploy the snapshot as-is or delete old Workers. Keep runtime services intact until a tested cutover and rollback plan exist.
