# Local fake provider contract

Status: local design/test only. This contract does not authorize R2, D1, Cloudflare, production, network access, public URLs, bytes, or a finalize/upload route.

## Boundary

The provider interface is limited to metadata-only `put`, `head`, and `delete` operations. Records are addressed by a server-created internal key and are always bound to `tenantId`, `documentId`, and `intentId`. The provider receives no authorization context, credentials, callbacks, URLs, or file bytes.

- `put(record)` is idempotent for the complete metadata binding; a conflicting reuse of the internal key returns `BINDING_CONFLICT`.
- `head(query)` returns metadata only for an exact tenant/document/intent binding; a mismatch returns `null` without an existence signal.
- `delete(query)` is binding-scoped and returns only `{ deleted: boolean }`.
- Public results never contain `storageKey`, `objectKey`, URLs, bytes, idempotency keys, credentials, or provider response details.
- `inspect()` exists only as a test fixture observation helper; it is not part of the provider contract and still returns no keys or idempotency keys.
- Unknown fields, transport fields, and reference-like fields are rejected before their values are read.
- Provider failures are injected for deterministic tests and normalized to `PROVIDER_FAILURE`.
- Expiry and one-time claim policy belong to the storage boundary; this metadata-only provider fixture does not silently claim to enforce them.

The fake implementation is in-memory and has no network calls, bindings, authorization logic, persistence, or external side effects. It is a contract fixture, not a production adapter.

## Required gate before a real provider

1. Run the same contract against an isolated provider implementation.
2. Add atomicity and retry semantics without weakening binding or leakage rules.
3. Review encryption, retention/deletion, orphan cleanup, audit redaction, and least-privilege credentials.
4. Keep finalize/upload routes and external bindings blocked until independent approval.
