# Cloudflare Worker Source Capture Status

Captured from Cloudflare into this private repository under `infrastructure/cloudflare/workers/<worker-name>/`.

## Captured source modules
The current migration branch contains source files for these 15 Workers:
- qabs-123-preview-c31cc600
- qabs-auth-staging-20261115
- qabs-commerce-reference-preview
- qabs-commerce-tenant-isolation-preview-20261107
- qabs-company-formation-page
- qabs-digital-portal-staging
- qabs-engineering-isolated-preview
- qabs-forms
- qabs-isolated-staging-worker-staging
- qabs-nine-portals-preview
- qabs-partnerships-preview-20261113
- qabs-portal-home-20261111
- qabs-preview-router-backup-20261115
- qabs-recovered-commerce-staging-20261110
- qabs-stores

Captured modules are source snapshots only. They have not yet been proven to build or run together as one application.

## Remaining source captures
These Workers still need source capture and review:
- qabs-recovered-dashboard-staging-20261110
- qabs-recovered-formation-staging-20261110
- qabs-services-preview
- qabs-stores-acceptance-preview
- qabs-unified-workspace-staging
- qabs-unified-workspace-staging-v2
- lingering-disk-d349 (source endpoint did not return a multipart module bundle in the initial read)

## Not yet captured
- Worker settings, compatibility dates/flags, routes, custom domains, service bindings, D1/KV/R2 bindings, and deployment configuration.
- Pages project source/build settings.
- D1 schema/migration history, KV key schemas, R2 object inventories, and dependency maps.

## Security and deployment state
- Source capture was scanned for common private-key and token patterns; no matching values were included in the captured modules.
- This is a pattern-based check, not a guarantee that all sensitive material is absent. Manual review and automated secret scanning remain required.
- No live secrets, customer data exports, D1 database contents, KV values, or R2 objects were copied.
- No Cloudflare resources, DNS, custom domains, or deployments were modified.
- Do not consolidate or delete runtime resources until the remaining captures, dependency mapping, tests, and rollback plan are complete.
