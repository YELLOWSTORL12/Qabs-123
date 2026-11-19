# QABS Cloudflare Resource Inventory — 2026-11-20

Read-only inventory captured for migration planning. No Cloudflare resources were modified.

## Pages projects

| Project | Build | Production branch | Source / domains |
|---|---|---|---|
| qabs-phase1-preview | `npm run build`, output `dist`, root `/` | `main` | GitHub `velouraa12-design/Qabs-123`; production deployments disabled; preview branches include `offline/local-data-backup-20261119` and `preview/qabs-unified-consolidated-20261120`; `qabs-phase1-preview.pages.dev` |
| qabs-workspace-reference-preview | empty build command, output `dist` | `autonomous/qabs-baseline-audit-20261118` | `qabs-workspace-reference-preview.pages.dev`, `studio-preview.qabs1.store` |
| qabs-123-demo | build config not returned | `main` | `qabs-123-demo.pages.dev`, `demo.qabs1.store` |
| qabs-services-complete | empty build command/output; caching disabled | `main` | `qabs-services-complete.pages.dev` |
| qabs-cloudflare-api | build config not returned | `main` | `qabs-cloudflare-api.pages.dev` |

Only `qabs-phase1-preview` is explicitly connected to the canonical GitHub repository in this inventory. The other Pages projects need source/deployment inspection before retirement. Do not remove or repoint their custom domains during migration.

## Worker settings and bindings

Only binding names/types and non-secret identifiers are recorded. Secret values are not requested or stored.

| Worker | Compatibility date | Non-secret bindings / dependencies |
|---|---|---|
| lingering-disk-d349 | 2026-11-17 | none returned |
| qabs-123-preview-c31cc600 | 2026-11-13 | service API → qabs-isolated-staging-worker-staging |
| qabs-auth-staging-20261115 | 2026-11-15 | plain APP_ENV, APP_ORIGIN; D1 DB → 3c377d25-40c6-423c-8efb-6073e242547f; secret binding names AUTH_MAIL_FROM, RESEND_API_KEY |
| qabs-commerce-reference-preview | 2025-01-01 | D1 DB → 79efe682-3cc5-48b8-9678-4c5f6855e6f6; secret binding name ACCOUNT_SECURITY_KEY; feature flags and app-origin vars |
| qabs-commerce-tenant-isolation-preview-20261107 | 2026-10-15 | D1 DB → 2d25e890-671a-4a32-91da-69446f7fef27; APP_ORIGIN |
| qabs-company-formation-page | 2025-01-01 | none |
| qabs-digital-portal-staging | 2025-01-01 | D1 DB → cb88d911-8b7f-45d3-b361-37d88f402333; R2 → qabs-formation-private-staging; service COMMERCE → qabs-stores; AI binding; secret binding names ACCOUNT_SECURITY_KEY, FORMATION_DATA_KEY, RESEND_API_KEY; feature flags |
| qabs-engineering-isolated-preview | 2025-01-01 | QABS_PREVIEW_ONLY |
| qabs-forms | 2026-10-11 | D1 DB → 5ce0fa7f-d455-4db0-bdeb-b9caec7b24fa; secret binding names RESEND_API_KEY, TURNSTILE_SECRET_KEY |
| qabs-isolated-staging-worker-staging | 2026-11-12 | D1 DB → bee3d2a1-def7-4e71-857e-3c21e42f809d; R2 → qabs-isolated-staging-artifacts-20261110 |
| qabs-nine-portals-preview | 2026-10-15 | none |
| qabs-partnerships-preview-20261113 | 2026-11-13 | D1 DB → a14876e3-0569-4f55-a0c2-862e5f6200f4 |
| qabs-portal-home-20261111 | 2026-10-15 | none |
| qabs-preview-router-backup-20261115 | 2026-11-13 | service API → qabs-isolated-staging-worker-staging |
| qabs-recovered-commerce-staging-20261110 | 2026-11-10 | D1 DB → 15b5be72-6554-490a-8d6c-ae1be9e36ad5; R2 → qabs-recovered-commerce-artifacts-20261110 |
| qabs-recovered-dashboard-staging-20261110 | 2026-11-10 | D1 DB → 4f4021d3-2ade-409f-b923-cf1bb5e0827b; R2 → qabs-recovered-dashboard-artifacts-20261110 |
| qabs-recovered-formation-staging-20261110 | 2026-11-10 | none |
| qabs-reference-public | 2025-01-01 | D1 DB → a0fd3654-d0cc-4606-a300-003cef120cd3 |
| qabs-services-preview | 2025-01-01 | D1 DB → 6180b976-335c-49f8-b714-74d9d94a08e8; secret binding name ACCOUNT_SECURITY_KEY |
| qabs-stores | 2026-10-15 | D1 DB → 26464e53-52d2-45e1-8fa8-c3fd64dab074; R2 → qabs-stores-images; services FORMATION → qabs-company-formation-page and STUDIO → qabs-digital-portal-staging; secret binding names include BACKUP_ENCRYPTION_KEY, DOCUMENT_ENCRYPTION_KEY, RESEND_API_KEY, SHOPIFY_CLIENT_ID, SHOPIFY_CLIENT_SECRET, STRIPE_SECRET_KEY and DNA live credentials |
| qabs-stores-acceptance-preview | 2025-01-01 | D1 DB → bd839609-07d8-4155-ae5c-d7bbcf9f0ade; secret binding name ACCOUNT_SECURITY_KEY |
| qabs-unified-workspace-staging | 2026-11-13 | service API → qabs-stores-acceptance-preview |
| qabs-unified-workspace-staging-v2 | 2026-11-13 | service API → qabs-stores-acceptance-preview |

## D1 databases

The API's `num_tables` field returned zero for several databases despite non-zero file sizes. This field is not reliable enough to conclude that any database is empty. Query `sqlite_master` read-only before preparing schema migrations; never delete or overwrite data based on this count.

| Database | UUID | Reported file size (bytes) |
|---|---|---:|
| qabs-auth-staging-20261115 | 3c377d25-40c6-423c-8efb-6073e242547f | 286720 |
| qabs-partnerships-preview-db-20261113 | a14876e3-0569-4f55-a0c2-862e5f6200f4 | 135168 |
| qabs-recovered-commerce-staging-20261110 | 15b5be72-6554-490a-8d6c-ae1be9e36ad5 | 737280 |
| qabs-recovered-dashboard-staging-20261110 | 4f4021d3-2ade-409f-b923-cf1bb5e0827b | 569344 |
| qabs-isolated-staging-db-20261110 | bee3d2a1-def7-4e71-857e-3c21e42f809d | 266240 |
| qabs-backup-restore-synthetic-20261107 | 92d4ae8c-2dfc-4eac-bed9-0f54f88e7552 | 28672 |
| qabs-commerce-tenant-isolation-preview-20261107 | 2d25e890-671a-4a32-91da-69446f7fef27 | 737280 |
| qabs-reference-public-db | a0fd3654-d0cc-4606-a300-003cef120cd3 | 143360 |
| qabs-commerce-reference-preview-db | 79efe682-3cc5-48b8-9678-4c5f6855e6f6 | 602112 |
| qabs-stores-acceptance-preview | bd839609-07d8-4155-ae5c-d7bbcf9f0ade | 479232 |
| qabs-services-preview | 6180b976-335c-49f8-b714-74d9d94a08e8 | 876544 |
| qabs-digital-portal-staging-db | cb88d911-8b7f-45d3-b361-37d88f402333 | 761856 |
| qabs-stores-db | 26464e53-52d2-45e1-8fa8-c3fd64dab074 | 1097728 |
| qabs-forms-db | 5ce0fa7f-d455-4db0-bdeb-b9caec7b24fa | 57344 |
| home- | 94c4d2ae-b8f8-492e-9792-3063440f4391 | 12288 |

## KV namespaces

- Commerce llms.txt — 1a5e3c5f944d4bc6947a5a91ba8dc41b
- AI Agent Visibility — 82f3b527bdfe4071b018d9b70c16631a
- qabs-recovered-dashboard-staging-upload-20261110 — e6c0aaa8ba5c4bd2a6c1c07cfffcee03

KV values were not exported.

## R2 inventory caveat

The R2 list endpoint did not return a normalized bucket array in this pass. Known R2 bucket names are listed only where confirmed through Worker bindings and previous inventory. Re-query the bucket inventory endpoint before any migration or retirement action.

## Migration restrictions

- Do not put live secret values, customer data, database exports, KV values, or private R2 objects into GitHub.
- Capture source, settings templates, schema, migrations, and runbooks in the private repository.
- Preserve current runtime dependencies until a consolidated application has passed build, integration, tenant-isolation, and rollback tests.
- No Worker/Pages deletion, production deployment, DNS update, domain repointing, or database mutation was performed.


## R2 buckets — confirmed inventory

The Cloudflare R2 bucket-list endpoint returned six buckets:
- qabs-d1-backups-private
- qabs-formation-private-staging
- qabs-isolated-staging-artifacts-20261110
- qabs-recovered-commerce-artifacts-20261110
- qabs-recovered-dashboard-artifacts-20261110
- qabs-stores-images

Only bucket names are recorded. No object bodies, private documents, or backups were copied to GitHub. Object inventories, lifecycle rules, CORS, and consumer references still need review.

## Pages source extraction note

The Pages `/source` read endpoint returned HTTP 405 for all five projects during this pass. Project settings and Git source linkage were captured above; direct-upload deployment artifacts were not exported. Preserve those projects until source artifacts are recovered or confirmed unnecessary.

## Empty Worker response

The `lingering-disk-d349` Worker settings endpoint exists, but its script endpoint returned an empty body in this pass. Its source was not captured; do not infer that it is safe to delete.


## Updated capture addendum — 2026-11-20

- The R2 endpoint returned six buckets: `qabs-d1-backups-private`, `qabs-formation-private-staging`, `qabs-isolated-staging-artifacts-20261110`, `qabs-recovered-commerce-artifacts-20261110`, `qabs-recovered-dashboard-artifacts-20261110`, and `qabs-stores-images`. Bucket contents were not exported.
- Read-only `sqlite_master` inspection confirmed schema objects in 14 of the 15 D1 databases; `home-` returned no schema objects. All 15 schema-only snapshots are stored under `../d1/live-schema-snapshots/`. No rows were exported.
- The earlier `num_tables=0` metadata values were misleading: the read-only schema query returned table/index/trigger definitions for most databases. Do not use that metadata field to decide a database is empty.
- Current custom domains and routes were re-read and saved in `domains-routes.json`. `preview.qabs1.store` currently targets Worker `qabs-123-preview-c31cc600`, not the Pages project directly.
- Worker source capture status is documented in `../workers/INDEX.md`; 318 module files were captured, four potential-secret modules withheld, and `lingering-disk-d349` returned a zero-byte script body.


## Worker routes and custom domains — read-only snapshot

Zone: `qabs1.store` (active).

| Route pattern | Worker |
|---|---|
| portal.qabs1.store/studio* | qabs-digital-portal-staging |
| portal.qabs1.store/studio/formation* | qabs-company-formation-page |
| portal.qabs1.store/reference-store* | qabs-reference-public |
| staging.qabs1.store/* | qabs-isolated-staging-worker-staging |
| staging.qabs1.store/recovered-formation/* | qabs-recovered-formation-staging-20261110 |
| staging.qabs1.store/recovered-dashboard/* | qabs-recovered-dashboard-staging-20261110 |
| staging.qabs1.store/recovered-commerce/* | qabs-recovered-commerce-staging-20261110 |
| portal.qabs1.store/ | qabs-portal-home-20261111 |

Custom Worker domains:
- `portal.qabs1.store` → `qabs-stores` (enabled, production environment).
- `test.qabs1.store` → `qabs-commerce-tenant-isolation-preview-20261107` (enabled).
- `preview.qabs1.store` → `qabs-123-preview-c31cc600` (enabled).

The current `preview.qabs1.store` hostname is a Worker custom domain, not the `qabs-phase1-preview.pages.dev` Pages project. Do not repoint it until the consolidated Pages app is tested and a rollback plan exists.



## Latest Pages deployments — read-only snapshot

| Project | Latest deployment | Environment / state | Trigger details |
|---|---|---|---|
| qabs-phase1-preview | ca35f5aa-b093-4214-a6b5-3e3d4f6a833b | preview / queued (idle) | GitHub push, branch `migration/capture-worker-sources-20261120`, commit `452975bff21fe762c492dd477d5db61bab731afb` |
| qabs-workspace-reference-preview | 7c937808-a7e2-4e7f-a3c7-36bb31881b77 | production / success | ad hoc, branch `autonomous/qabs-baseline-audit-20261118`, commit `4f9c6c632393d3b7711c33dd09c9da8fcdb25acb`; alias `studio-preview.qabs1.store` |
| qabs-123-demo | 8fd5cc35-19b3-46d6-88cd-cbf9e2f83a3a | production / success | ad hoc Pages upload; no commit SHA returned; alias not returned |
| qabs-services-complete | 85758a93-7785-47ed-a0bc-1fdf0f1ca08e | production / success | ad hoc Pages upload; commit message `Create complete QABS Arabic services page`; no commit SHA returned |
| qabs-cloudflare-api | ad2f2a92-3897-428c-85ec-9a3dcbc42b7c | production / success | ad hoc Pages upload; no commit SHA returned |

The latest qabs-phase1-preview deployment is queued/idle, not confirmed as successfully deployed. The Pages source endpoint returned HTTP 405; the other four projects' ad-hoc deployment bundles have not been extracted. Do not treat their deployment URLs or successful historical deployment state as proof that source has been migrated.
