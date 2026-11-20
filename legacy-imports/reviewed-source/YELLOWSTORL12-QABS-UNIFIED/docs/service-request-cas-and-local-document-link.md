# Service-request CAS and local document-link contract

Status: local Draft PR only. This package does not create a provider, write R2/D1/Cloudflare, run a migration, persist idempotency state externally, or claim a distributed guarantee.

## Route inventory and strict matching

The local worker already has one service-request route, one document-metadata route, and one upload-intent route. The worker injects the document routes only when a test/local caller supplies `documentRoutes`; production wiring is intentionally absent.

| Route | Allowed method | Invalid method/path |
| --- | --- | --- |
| `/api/service-requests` | `GET`, `POST` | `405` for known path, `404` for trailing/extra path |
| `/api/service-requests/:req_uuid` | `PATCH` | `405` for known item path, `404` for extra or unsafe segment |
| `/api/documents/:doc_uuid/metadata` | `GET` | `405` for known path, `404` for extra path |
| `/api/documents/:doc_uuid/upload-intents` | `POST` | `405` for known path, `404` for extra path |

Parsing is exact: trailing slashes, extra segments, decoded slash characters, and unsafe identifiers do not fall through to another route. Body objects are allowlisted before field getters are used.

## Transition and CAS contract

The explicit matrix is:

- `draft -> submitted` (requester/member scope)
- `submitted -> in_review` (operations)
- `in_review -> needs_info | approved | rejected` (operations)
- `needs_info -> submitted` (original requester)
- `approved -> in_progress -> completed -> closed` (operations)
- `rejected` and `closed` are terminal

Every PATCH requires `tenantId`, `status`, `expectedRevision`, and an 8–128 character `idempotencyKey`. Tenant membership is checked before the row lookup; operations must still supply a tenant. The row lookup and update both bind `id` and `tenant_id`. The update is conditional on the previous status and `updated_at`, and a non-single-row write returns `409 STALE_REVISION`.

The current schema has no revision column, so the local contract uses `updated_at` as an opaque revision token and an in-process coordinator to serialize one isolate. This is not a substitute for a durable conditional write or durable idempotency record before RC.

Idempotency is scoped to `(tenantId, requestId, actorId, idempotencyKey)` and fingerprints the expected revision plus target status. A same-scope/same-fingerprint retry replays; reuse with a different fingerprint returns `409 IDEMPOTENCY_CONFLICT`; a failed pre-commit operation is not recorded and can be retried. There is no cross-request or cross-tenant replay.

## Document link contract

`linkDocumentToServiceRequest` is a pure local contract. It requires the same tenant, the request owner as document owner, matching document and intent identifiers, an unexpired intent, a non-terminal request, and an authorized requester/member or operations principal. It returns only:

- `serviceRequestId`, `tenantId`, `documentId`, `intentId`
- `documentStatus`, `intentExpiresAt`

It does not return bytes, content, upload URLs, storage keys, nonces, authorization data, or an idempotency key. The route tests use synthetic metadata and intent generators only.

## Local verification

- `node --test tests/staging-journey/service-request-lifecycle.test.mjs`
- `node --test tests/staging-journey/service-request-cas-e2e.test.mjs`
- Full local regression is required before the Draft PR is considered complete.

## Pre-RC gates and explicit limits

1. Replace the local `updated_at` CAS with provider-backed conditional writes and define retry semantics for timeout-after-commit.
2. Persist idempotency records with retention/expiry and tombstone/uniqueness rules; prove delete/replay behavior across restarts and multiple isolates.
3. Define provider retention and deletion guarantees, including orphan cleanup after metadata/provider failure.
4. Add hosted CI/E2E against the real persistence boundary. These tests intentionally do not run here.
5. Review remaining broad legacy routes (including banking/cart/order prefixes) for the same strict parser property.
6. Perform migration preflight/backfill/dual-read/rollback design separately; this change does not alter schema or execute a migration.

Therefore this package is a local contract and regression improvement, not an RC or launch-readiness claim.
