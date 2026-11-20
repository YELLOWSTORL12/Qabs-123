# Local conditional storage contract

Status: local design and synthetic tests only. This document does not authorize R2, D1, Cloudflare, production, network access, public URLs, bytes, persistence, or a finalize/upload route.

## Contract

`services/storage-provider-cas-contract/index.mjs` is a deliberately narrow fake-provider contract for the remaining pre-RC gate:

- `put(record, { expectedRevision })` is a metadata-only conditional create. The default expected revision is `0`; a same-binding retry returns `replayed: true`, while a different binding cannot reuse the internal key.
- Intent uniqueness is scoped to `(tenantId, documentId, intentId)`.
- Idempotency uniqueness is scoped to `(tenantId, documentId, idempotencyKey)`, so the same idempotency key cannot be moved to another intent inside that tenant/document scope. A different tenant or document remains isolated.
- `head(query)` requires the exact tenant/document/intent binding and returns only public metadata plus a revision. It never returns `storageKey` or `idempotencyKey`.
- `delete(query, { expectedRevision })` is a compare-and-set delete. A stale revision returns `CAS_CONFLICT` without mutation. Once committed, the tombstone makes an ambiguous post-commit retry return `replayed: true` rather than deleting twice.
- Expiry and delete move the record to an in-memory tombstone. Tombstones block intent/idempotency reuse for the lifetime of this fixture; this is a local safety model, not a provider retention guarantee.
- Failure injection has before-commit and after-commit phases so tests distinguish no-mutation failures from ambiguous outcomes that must be replay-safe.

Unknown, byte, URL, callback, authorization, and future fields are rejected by strict allowlists before property values are read. Errors are code-only and public projections omit internal keys and idempotency keys.

## Limits and release gates

The fake is not proof of provider atomicity, conditional-write behavior, retry guarantees, retention, deletion, orphan reconciliation, or durable tombstones. Before any external adapter:

1. Map these semantics to the provider's conditional write primitives and define retry behavior for ambiguous responses.
2. Prove durable uniqueness/tombstone retention across expiry, deletion, retries, failover, and concurrent writers.
3. Verify provider deletion/retention/orphan cleanup and least-privilege credentials in a separate review.
4. Keep production persistence, real bindings, finalize/upload, and hosted E2E blocked until those gates are approved.
