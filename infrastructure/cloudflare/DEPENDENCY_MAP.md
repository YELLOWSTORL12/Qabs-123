# QABS Cloudflare dependency map

Read-only dependency map captured 2026-11-20 from Worker settings, custom domains, routes, and Cron Trigger schedules.

## Service-binding graph

| Caller Worker | Binding | Target Worker |
|---|---|---|
| `qabs-123-preview-c31cc600` | `API` | `qabs-isolated-staging-worker-staging` |
| `qabs-preview-router-backup-20261115` | `API` | `qabs-isolated-staging-worker-staging` |
| `qabs-digital-portal-staging` | `COMMERCE` | `qabs-stores` |
| `qabs-stores` | `FORMATION` | `qabs-company-formation-page` |
| `qabs-stores` | `STUDIO` | `qabs-digital-portal-staging` |
| `qabs-unified-workspace-staging` | `API` | `qabs-stores-acceptance-preview` |
| `qabs-unified-workspace-staging-v2` | `API` | `qabs-stores-acceptance-preview` |

**Critical cycle:** `qabs-stores` calls `qabs-digital-portal-staging` through `STUDIO`, while `qabs-digital-portal-staging` calls `qabs-stores` through `COMMERCE`. A single-Worker migration must replace these service bindings with explicit in-process module adapters/router calls and test for recursion, request-context preservation, and auth boundaries.

## Hostname and route entry points

- `preview.qabs1.store` → `qabs-123-preview-c31cc600` → service binding `API` → `qabs-isolated-staging-worker-staging`.
- `portal.qabs1.store` → `qabs-stores`.
- `test.qabs1.store` → `qabs-commerce-tenant-isolation-preview-20261107`.
- `studio-preview.qabs1.store` → Pages project `qabs-workspace-reference-preview`.
- `demo.qabs1.store` → Pages project `qabs-123-demo`.
- Eight Worker routes are captured in `inventory/domains-routes.json`; do not change them until the new entrypoint passes route-level tests.

## Worker data bindings observed

| Worker | Binding | Resource |
|---|---|---|
| `qabs-auth-staging-20261115` | `DB` | D1 `3c377d25-40c6-423c-8efb-6073e242547f` |
| `qabs-commerce-reference-preview` | `DB` | D1 `79efe682-3cc5-48b8-9678-4c5f6855e6f6` |
| `qabs-commerce-tenant-isolation-preview-20261107` | `DB` | D1 `2d25e890-671a-4a32-91da-69446f7fef27` |
| `qabs-digital-portal-staging` | `DB` | D1 `cb88d911-8b7f-45d3-b361-37d88f402333` |
| `qabs-digital-portal-staging` | `FORMATION_DOCUMENTS` | R2 `qabs-formation-private-staging` |
| `qabs-forms` | `DB` | D1 `5ce0fa7f-d455-4db0-bdeb-b9caec7b24fa` |
| `qabs-isolated-staging-worker-staging` | `DB` | D1 `bee3d2a1-def7-4e71-857e-3c21e42f809d` |
| `qabs-isolated-staging-worker-staging` | `ARTIFACTS` | R2 `qabs-isolated-staging-artifacts-20261110` |
| `qabs-partnerships-preview-20261113` | `DB` | D1 `a14876e3-0569-4f55-a0c2-862e5f6200f4` |
| `qabs-recovered-commerce-staging-20261110` | `DB` | D1 `15b5be72-6554-490a-8d6c-ae1be9e36ad5` |
| `qabs-recovered-commerce-staging-20261110` | `IMAGES` | R2 `qabs-recovered-commerce-artifacts-20261110` |
| `qabs-recovered-dashboard-staging-20261110` | `DB` | D1 `4f4021d3-2ade-409f-b923-cf1bb5e0827b` |
| `qabs-recovered-dashboard-staging-20261110` | `IMAGES` | R2 `qabs-recovered-dashboard-artifacts-20261110` |
| `qabs-reference-public` | `DB` | D1 `a0fd3654-d0cc-4606-a300-003cef120cd3` |
| `qabs-services-preview` | `DB` | D1 `6180b976-335c-49f8-b714-74d9d94a08e8` |
| `qabs-stores` | `DB` | D1 `26464e53-52d2-45e1-8fa8-c3fd64dab074` |
| `qabs-stores` | `IMAGES` | R2 `qabs-stores-images` |
| `qabs-stores-acceptance-preview` | `DB` | D1 `bd839609-07d8-4155-ae5c-d7bbcf9f0ade` |

The inventory includes 15 D1 databases, six R2 buckets, and three KV namespaces. No KV namespace binding appeared in the 23 Worker settings inspected. Some D1/R2 resources are archival, synthetic, or recovery variants; do not bind all resources indiscriminately into the new Worker.

## Scheduled work that must survive consolidation

Cloudflare Cron Triggers execute in UTC.

| Current Worker | Cron | Observed handler purpose |
|---|---|---|
| `qabs-forms` | `*/5 * * * *` | Retry/check notification outbox delivery and clean old rate-limit records. |
| `qabs-stores` | `* * * * *` | Dispatch a small batch of pending alerts. |
| `qabs-stores` | `17 3 * * *` | Daily operations, cleanup, subscription-expiry notices, and alert dispatch. |

The unified Worker's `scheduled()` handler must route by exact `controller.cron` value to preserve the different D1 bindings and job semantics.

## Consolidation requirements

1. Preserve each active database and bucket as a separate binding initially; do not merge data during code consolidation.
2. Introduce explicit environment adapters (for example, `STORES_DB`, `FORMS_DB`, `FORMATION_DB`) so the legacy modules do not accidentally share a generic `DB` binding.
3. Replace the `STORES ↔ STUDIO` service-binding cycle with a tested internal router.
4. Route the formation module through the same in-process dispatcher, preserving authentication and request origin checks.
5. Preserve both Cron schedules and test each scheduled branch locally before cutover.
6. Keep existing Workers, Pages projects, domains, routes, D1, KV, and R2 resources live until the unified Worker has passed acceptance tests and rollback is ready.

No Cloudflare resources were modified while producing this map.
