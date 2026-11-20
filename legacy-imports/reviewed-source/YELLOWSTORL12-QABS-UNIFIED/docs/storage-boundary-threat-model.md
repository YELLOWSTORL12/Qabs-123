# Local storage boundary and threat model

Status: design-only, synthetic tests only. This document does not authorize R2, D1, Cloudflare, production, public URLs, or a finalize/upload route.

## Boundary contract

`services/storage-boundary/index.mjs` is a provider-neutral, dependency-injected metadata boundary. It contains no authorization, credentials, provider bindings, network calls, byte ingestion, or public URL generation.

The caller supplies only `tenantId`, opaque `documentId`, `intentId`, idempotency key, content type, declared size, and created/expiry timestamps. The adapter validates the 10 MiB limit and inclusive 5–15 minute TTL window. It creates a server-internal storage key through an injected key factory, stores it only inside the fake adapter, and never returns it. Client-supplied bytes, object keys, URLs, and storage references are rejected.

The fake adapter is intentionally in-memory and metadata-only. `reserve` is idempotent for the complete binding and accepts only a server-created `internal/...` key; `claim` is one-time; expiry returns a conflict; cross-tenant or cross-document lookups return not-found; concurrent claims and reservations are serialized for atomic map mutation; and `cleanupOrphans` removes expired records. Provider failures are injected for deterministic tests. The separate provider fixture does not claim to enforce expiry or one-time claim policy.

## Threats and controls

| Threat | Control in this local boundary | Remaining requirement before a real provider |
| --- | --- | --- |
| Cross-tenant traversal | Every reservation and claim binds tenant, document, and intent; mismatches do not return a record. | Repeat with provider key policy and authorization review. |
| Confused deputy | No authorization code or implicit principal is present in the adapter; caller must bind an already-authorized intent. | Prove route-to-adapter call graph and deny ambient provider credentials. |
| Replay / race | Complete-binding idempotency, per-intent serialization, one-time claim, expiry checks. | Atomic conditional writes/claims and retry semantics in the provider adapter. |
| MIME spoofing | Allowlist and declared metadata are bounded; no content bytes are accepted here. | Content sniffing/AV policy must run in an isolated scanning path before acceptance. |
| File/zip bombs | 10 MiB declared-size ceiling and no byte ingestion in this layer. | Stream limits, decompression quotas, malware scanning, and resource budgets. |
| SSRF via metadata/callbacks | No URLs, callbacks, network calls, or provider references are accepted. | Reject/allowlist callback destinations and metadata URLs at the integration boundary. |
| Secrets in logs | No secrets/credentials/bytes are created or logged; public projections omit internal keys. | Redaction tests for provider errors, request IDs, headers, and structured logs. |
| Orphaned reservations | Expiry-aware cleanup returns only a count, never keys or URLs. | Provider-side lifecycle cleanup, retention, deletion, and failure reconciliation. |

## Required gate before any external integration

1. Independent review of this boundary and threat model.
2. A provider adapter with the same interface and no authorization logic.
3. Contract tests against a fake provider for atomicity, retries, provider errors, cleanup, and no key/URL leakage.
4. Threat-model review covering encryption, retention/deletion, audit bounds, least-privilege credentials, and operational recovery.
5. No implementation of a finalize route or public upload path until the above gate is approved.
