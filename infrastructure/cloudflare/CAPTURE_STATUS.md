# Cloudflare Worker Source Capture Status

Source snapshots are staged in this private repository under `infrastructure/cloudflare/workers/<worker-name>/`.

## Worker folders currently present
The latest branch tree contains source snapshot folders for:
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
- qabs-recovered-dashboard-staging-20261110
- qabs-stores

These are source snapshots only. The modules have not yet been proven to build or run together as one application; some folders may represent partial captures or historical variants.

## Remaining source captures
- qabs-recovered-formation-staging-20261110
- qabs-services-preview
- qabs-stores-acceptance-preview
- qabs-unified-workspace-staging
- qabs-unified-workspace-staging-v2
- lingering-disk-d349 (the initial script endpoint did not return a multipart module bundle)

## Not yet captured
- Worker settings, compatibility dates/flags, routes, custom domains, service bindings, D1/KV/R2 bindings, and deployment configuration.
- Pages project source/build settings.
- D1 schema/migration history, KV key schemas, R2 object inventories, and dependency maps.

## Security and deployment state
- Captured source was scanned for common private-key and token patterns; no matching values were included in the captured modules.
- This is a pattern-based check, not a guarantee that all sensitive material is absent. Manual review and automated secret scanning remain required.
- No live secrets, customer data exports, D1 database contents, KV values, or R2 objects were copied.
- No Cloudflare resources, DNS, custom domains, or deployments were modified.
- Do not consolidate or delete runtime resources until remaining captures, dependency mapping, tests, and rollback plan are complete.
