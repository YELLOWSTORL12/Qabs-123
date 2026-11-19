# QABS Cloudflare Migration Status — 2026-11-20

## Scope and safety

This is a source/configuration capture only. No Cloudflare Worker, Pages project, D1 database, R2 bucket, KV namespace, route, custom domain, DNS record, secret, or live customer record was changed or deleted. No deployment was triggered.

The canonical repository `velouraa12-design/Qabs-123` was verified as **Private** before private source capture.

## Captured into GitHub

- Worker source modules: **322 modules** across **22 readable Worker scripts** were compared against GitHub using Git blob SHA-1 and have **zero missing or different source files** after capture.
- One exception: `lingering-disk-d349` returns an empty/non-multipart response from the script-content endpoint. Its settings were captured, but its source could not be extracted by this method. It remains an open item, not a successful source capture.
- Sanitized runtime inventory: `runtime-inventory.json` records 23 Worker settings and binding names/types, 5 Pages projects, 15 D1 databases, 6 R2 buckets, and 3 KV namespaces. Secret values and plain-text binding values are intentionally omitted.
- D1 schema-only exports: 15 databases, **897 schema objects** in total, captured in `d1-schemas/schema-group-01.sql` through `schema-group-05.sql`. These exports query only `sqlite_master`; no application/customer rows were exported.
- Worker source archives live under `infrastructure/cloudflare/workers/<worker-name>/`.
- The earlier migration register is `MIGRATION_REGISTER.md`.

## Current Pages baseline

The Pages project `qabs-phase1-preview` is connected to this GitHub repository, builds with `npm run build`, and publishes `dist`. Four other Pages projects were also present in the account inventory. They have not been retired or modified.



## Current routing snapshot

The read-only route/domain inventory is included in `runtime-inventory.json`:
- `preview.qabs1.store` is currently a Worker Custom Domain attached to `qabs-123-preview-c31cc600`, not to the Git-connected Pages project.
- `portal.qabs1.store` is attached to `qabs-stores`.
- `test.qabs1.store` is attached to `qabs-commerce-tenant-isolation-preview-20261107`.
- Eight zone Worker Routes currently dispatch to multiple legacy Workers.

No custom domain or route was reassigned. A one-project cutover must include a reviewed route/domain plan; do not assume the Git-connected Pages project currently serves `preview.qabs1.store`.

## Dependencies that prevent a blind one-Worker cutover

The current runtime is not just a static website:
- `qabs-digital-portal-staging` uses its own D1 database and a private R2 bucket, and has a service binding to `qabs-stores`.
- `qabs-stores` uses a different D1 database and the `qabs-stores-images` R2 bucket, plus service bindings to the formation and digital-portal workers.
- Other workers use separate D1 databases, service bindings, and feature-specific settings.

The modules can be versioned together in GitHub, but moving them into one runtime requires deliberate refactoring of environment bindings and database aliases. A single `env.DB` cannot transparently represent several different existing D1 databases without code changes. Preserve these live services and data until the unified runtime passes isolated tests.



**D1 inventory note:** Cloudflare's database-list metadata reported `num_tables: 0` for these databases, but read-only `sqlite_master` queries returned 897 actual schema objects. The schema exports are based on `sqlite_master`, not the inconsistent summary field; this is why the live D1 databases must not be treated as empty.



## Integration blockers found during entrypoint review

- The digital-portal Worker and the public forms Worker both expose `/api/requests`. Their request contracts differ, so a unified router must assign an explicit route (for example, a versioned contact-form path) and update the corresponding frontend before cutover.
- The digital-portal Worker calls the commerce Worker through the `COMMERCE` service binding, while the commerce Worker calls back into the digital portal through `STUDIO` and also calls the formation Worker through `FORMATION`. A single runtime needs explicit in-process adapters and recursion-safe dispatch; simply copying the modules or binding all code to one `env.DB` is not sufficient.
- Auth, forms, digital-portal, and commerce use separate D1 databases. The unified entrypoint must preserve those database boundaries with distinct bindings until a separately reviewed schema/data migration is completed.

## Secrets and data policy

- Actual secrets remain in Cloudflare secret bindings; only binding names are recorded.
- D1 exports contain schema only. Do not commit live rows, customer records, backups, R2 object bodies, or KV values.
- R2 and KV remain live Cloudflare data services until a separately tested migration is approved.
- No production deployment, DNS change, custom-domain reassignment, payment change, or resource deletion is authorized by this capture.

## Architecture research

Cloudflare documents a supported Pages-to-Workers migration path. Workers Static Assets can serve the built frontend and backend APIs in one Worker deployment; the migration requires an explicit `assets.directory`, explicit SPA/404 behavior, and deliberate migration of bindings and environment variables. Secrets should remain in Cloudflare or Wrangler secret storage, not Git.

Official guide: https://developers.cloudflare.com/workers/static-assets/migration-guides/migrate-from-pages/

The single-project target should be selected after the application entrypoint and each D1/R2/service-binding dependency have been mapped and tested. This capture does not itself make the current Workers one runtime.



## GitHub CI result

The QABS Platform CI & Quality Check completed successfully on the captured-source branch: dependency installation, TypeScript/lint checks, automated tests, application build, and security/secret scan all passed. These checks validate the repository's current app and captured files; they do not yet prove the future unified Worker runtime, live D1/R2 bindings, or custom-domain cutover.

## Remaining work

1. Resolve the source retrieval exception for `lingering-disk-d349`.
2. Review D1 schemas and map each legacy database to the canonical data model; no database consolidation has occurred.
3. Refactor the required backend modules behind one tested entrypoint and explicit binding adapters.
4. Add a single deployment configuration and preview workflow without production or DNS changes.
5. Run integrated API, auth, tenant-isolation, and D1/R2 binding tests against the unified preview.
7. Only after successful tests and a rollback plan, prepare a preview cutover for approval.
8. Retain legacy Cloudflare resources until the unified preview is verified and the user approves retirement.

