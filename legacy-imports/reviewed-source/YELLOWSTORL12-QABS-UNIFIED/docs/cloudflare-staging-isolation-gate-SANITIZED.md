# Cloudflare staging isolation gate — sanitized reference

Status: **READ-ONLY FINDINGS / NOT A DEPLOYMENT AUTHORIZATION**

Source: `YELLOWSTORL12/QABS-UNIFIED` branch `agent/cloudflare-isolation-gate-20261110`
Source path: `docs/cloudflare-staging-isolation-gate.md`
Source blob SHA: `b6296d0b9a46330e81b2e3af9374930a316aa688`
Source observation date: 2026-11-10

This destination copy is intentionally sanitized. Exact Worker, database, bucket, route, domain, object-size, and resource identifiers from the source were omitted. The source branch remains unchanged.

## Review summary

The source inspection identified potentially unsafe cross-environment service bindings, an isolated database not confirmed as bound, non-empty object-storage buckets, incomplete CORS/object-lock evidence, and a discrepancy between historical schedule notes and the inspected schedule endpoint. These are historical findings from 2026-11-10, not current Cloudflare state. Re-check the connected account before relying on any resource-level conclusion.

## Release-blocking acceptance criteria

Keep staging blocked until a reviewed, non-production change demonstrates:

1. Every staging Worker uses only staging D1, R2, KV, Queue, Durable Object, and service-binding targets.
2. No staging binding resolves to a production service or production database.
3. Staging service bindings use an explicitly non-production environment and are verified from deployed settings.
4. Staging domains and routes are separated from customer-facing production domains; no production hostname is used for synthetic write tests.
5. The isolated staging database is bound to the intended staging Worker, with schema and migration version recorded.
6. Storage ownership, lifecycle, CORS, and access policy are reconciled from authoritative read-only endpoints without exposing object contents or secret values.
7. Synthetic tenant data is used for write, retry, idempotency, cross-tenant, backup, and restore tests.
8. Cron schedules, queues, email destinations, payment webhooks, and external credentials are disabled or pointed to sandbox/test endpoints.
9. Rollback is rehearsed with a documented previous deployment/version and no production data mutation.
10. An independent reviewer signs the isolation evidence before merge, production migration, DNS change, or deployment.

## Approval-required actions

This reference does not authorize rebinding Workers, changing service environments, creating/deleting/migrating D1 or R2 resources, changing domains/routes/DNS/secrets, writing to production bindings, deploying, or merging a release candidate.

## Evidence package

Collect a sanitized binding matrix, staging schema/migration hash, route/domain map, cron/webhook map, synthetic test results, backup/restore evidence, and independent review record. Treat storage as potentially containing non-test data until the owner confirms otherwise. Do not include secret values, customer data, object bytes, signed URLs, or object names.

## Validation boundary

This is a sanitized historical checklist, not a current account audit or proof of staging readiness. No tests were run; no Cloudflare resources were read or modified as part of this archival import.
