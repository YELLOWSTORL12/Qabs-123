# Cloudflare staging isolation gate

Status: **READ-ONLY FINDINGS / NOT A DEPLOYMENT AUTHORIZATION**

Observed on 2026-11-10 from the connected Cloudflare account. This document records an acceptance gate; it does not change Workers, D1, R2, Pages, routes, domains, secrets, or DNS.

## Observed resources

- Workers inventory returned 11 scripts, including `qabs-digital-portal-staging` and `qabs-stores`.
- D1 inventory returned 11 databases, including `qabs-digital-portal-staging-db` and `qabs-isolated-staging-db-20261110`.
- `qabs-isolated-staging-db-20261110` was visible in the account inventory but was not bound to any of the 11 Worker settings inspected.
- `qabs-digital-portal-staging` has a `COMMERCE` service binding to `qabs-stores` with `environment=production` and a D1 binding to `qabs-digital-portal-staging-db`.
- `qabs-stores` has a `STUDIO` service binding to `qabs-digital-portal-staging` with `environment=production` and a D1 binding to `qabs-stores-db`.
- Worker domains reported `portal.qabs1.store` on `qabs-stores/production` and `test.qabs1.store` on `qabs-commerce-tenant-isolation-preview-20261107/production`.
- Worker routes on the inspected zone included `portal.qabs1.store/studio*` to `qabs-digital-portal-staging`, `portal.qabs1.store/studio/formation*` to `qabs-company-formation-page`, and `portal.qabs1.store/reference-store*` to `qabs-reference-public`.
- The queue inventory returned no rows. The inspected Worker schedule endpoints also returned no rows; this differs from earlier historical notes that mentioned cron schedules and requires reconciliation before treating schedules as absent.
- The two inspected Pages projects returned no custom-domain rows through the Pages domains endpoint.
- Direct read-only R2 lookup confirmed buckets `qabs-formation-private-staging` and `qabs-stores-images` exist. Each has one enabled default multipart-abort lifecycle rule with a 604800-second age threshold. Neither bucket has a CORS configuration, and both have zero object-lock rules in the returned settings.
- A metadata-only object probe found at least one object in each bucket. The probe returned only size/etag metadata (1,185,977 bytes and 109 bytes respectively); object names and contents were not returned or read. The buckets are therefore not empty test fixtures and require explicit backup, retention, and synthetic-data handling before testing.

## Release-blocking acceptance criteria

The staging gate remains **BLOCKED** until all criteria below are demonstrated in a non-production change review:

1. Every staging Worker uses only staging D1, R2, KV, Queue, Durable Object, and service-binding targets.
2. No staging binding resolves to a production service or production database.
3. Staging service bindings use an explicitly non-production environment, or the platform's documented equivalent, and are verified from the deployed settings.
4. Staging domains and routes are clearly separated from customer-facing production domains; no production hostname is used for synthetic write tests.
5. The isolated staging database is bound to the intended staging Worker, with schema and migration version recorded.
6. R2 bucket existence, ownership, lifecycle, CORS, and access policy are reconciled from an authoritative endpoint without exposing object contents or secret values.
7. Synthetic tenant data is used for write, retry, idempotency, cross-tenant, backup, and restore tests.
8. Cron schedules, queues, email destinations, payment webhooks, and external service credentials are either disabled or pointed to sandbox/test endpoints.
9. Rollback is rehearsed with a documented previous deployment/version and no production data mutation.
10. An independent reviewer signs the isolation evidence before any merge, production migration, DNS change, or deployment.

## Approval-required actions

The following are intentionally not performed by this branch:

- Rebinding a Worker or changing a service environment.
- Creating, deleting, or migrating D1/R2 resources.
- Changing custom domains, routes, DNS, or secrets.
- Running writes against production bindings.
- Deploying or merging a release candidate.

## Next safe evidence package

Collect a sanitized binding matrix, staging schema/migration hash, route/domain map, cron and webhook map, synthetic test results, backup/restore evidence, and an independent review record. Reconcile the schedule endpoint discrepancy and decide whether CORS is intentionally absent for private buckets before marking storage inventory complete. Treat both buckets as containing non-test data until an authorized owner confirms otherwise. Do not include secret values, customer data, object bytes, signed URLs, or object names in the evidence package.