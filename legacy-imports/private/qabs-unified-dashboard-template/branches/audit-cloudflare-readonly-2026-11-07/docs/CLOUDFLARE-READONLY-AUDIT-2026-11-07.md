# QABS Cloudflare Read-only Audit — 2026-11-07

## Scope and safety

This document records read-only observations from the connected Cloudflare account. No Worker, D1, R2, KV, Pages, DNS, Shopify, payment, email, or production data was modified. No secrets or customer records were read or copied.

## Source repository

- Repository: `velouraa12-design/qabs-unified-dashboard-template`
- Default branch: `main`
- Latest inspected commit: `eaca3945d45695efe5cf00d7dc19ea3b1de5f3d7`
- The repository README documents a 30-part Base64 archive and a restore script with an expected SHA-256 checksum.
- The archive has not yet been restored in the current execution environment. A direct Git clone failed because outbound DNS/network access from the local container is unavailable. Therefore no build or source-level test is claimed from this archive in this pass.

## Worker source fingerprint verification

Previously computed SHA-256 comparisons against the current Cloudflare multipart Worker source returned:
- `qabs-digital-portal-staging`: 54/54 expected modules matched.
- `qabs-stores`: 19/19 expected modules matched.
- `qabs-forms`: 1/1 expected module matched.

Total: 74/74 modules matched against the local baseline manifest used for those comparisons. This is not proof that all 209 previously inventoried source units or all account resources are represented in this archive.

## Worker configuration observations

### `qabs-digital-portal-staging`

The settings include:
- `APP_ORIGIN` set to the public portal origin.
- `APP_BASEPATH` set to `/studio`.
- A service binding named `COMMERCE` targeting `qabs-stores` in the `production` environment.
- A D1 binding to `qabs-digital-portal-staging-db`.
- An R2 binding to `qabs-formation-private-staging`.
- AI, email-related and authentication-related bindings.

Although its tags include `isolated-staging`, the production service binding and public origin mean isolation has not been demonstrated. Do not use this Worker as an isolated test environment until its complete dependency graph and routing are proven separate.

### `qabs-stores`

The settings include:
- A D1 binding to `qabs-stores-db`.
- An R2 binding to `qabs-stores-images`.
- A service binding named `STUDIO` targeting `qabs-digital-portal-staging` in the `production` environment.
- Secret bindings for email, Shopify, Stripe, document/backup encryption and external service integrations.

Secret values were not retrieved. Presence of a secret binding does not prove that the corresponding integration is enabled or successfully operating.

### `qabs-forms`

The settings include D1, email-provider and Turnstile secret bindings. Secret values were not retrieved.

## D1 metadata and referential checks

Read-only metadata queries were run against seven named D1 databases. Table/index/trigger counts are schema metadata only; no customer rows were queried.

| Database | Tables | Indexes | Triggers | Foreign-key check |
|---|---:|---:|---:|---|
| qabs-stores-db | 58 | 24 | 30 | No violations returned |
| qabs-digital-portal-staging-db | 45 | 27 | 24 | No violations returned |
| qabs-forms-db | 3 | 1 | 0 | No violations returned |
| qabs-stores-acceptance-preview | 37 | 22 | 16 | No violations returned |
| qabs-services-preview | 39 | 25 | 20 | No violations returned |
| qabs-commerce-reference-preview-db | 47 | 27 | 20 | No violations returned |
| qabs-reference-public-db | 9 | 2 | 0 | No violations returned |

A direct `PRAGMA integrity_check` attempt was denied by the D1 API with `SQLITE_AUTH`; database integrity is therefore **not** certified by this audit. The successful foreign-key checks are narrower and must not be represented as full database integrity checks.

## Risks and next actions

1. Prove isolation for the proposed staging environment: no production service bindings, production origins, production secrets, live routes, or shared customer-data databases.
2. Restore and verify the 30-part source archive using the repository's `restore.py` and expected SHA-256 before making source edits.
3. Compare the restored archive's module inventory and hashes with all current Worker modules and deployment metadata.
4. Inspect D1 schemas and migrations in the restored source; do not run migrations against production.
5. Obtain a separate, verified backup/restore proof before any staging resource creation or deployment.
6. Keep production publishing, DNS, checkout, payment activation, customer-data migration, and destructive operations blocked pending their separately required approvals.

## Conclusion

The audit establishes a useful source baseline and confirms 74 module hash matches plus clean foreign-key-check results across seven D1 schemas. It does **not** establish a fully isolated staging environment, full D1 integrity, full source completeness, successful E2E behavior, or deployment readiness.
