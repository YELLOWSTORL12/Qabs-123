# Document upload-intent candidate review — not an upload implementation

> Read-only review of `YELLOWSTORL12/QABS-UNIFIED` branch `agent/uuid-ttl-contract-fix-20261109`.
> This note imports no runtime code. It records the limits of the reviewed source and is not a security certification.

## Reviewed source artifacts

- `services/document-upload-intent/index.mjs` — `19097cc8bd21e266f05aaef03858424e606fab55`
- `services/document-upload-intent/route.mjs` — `7107088f7d73c296e8c7ef2f54c56d6eb90c1a08`
- `services/document-metadata-index.mjs` — `a3d7fa38a994436d859ebc9fce4eb1c26d59b798`
- `services/document-metadata/route.mjs` — `5d2559327da4a622590f1f7bfff771b172efa038`
- `tests/staging-journey/document-upload-intent.test.mjs` — `1638f3b26661bfa389150d598697f752e3221aa8`

## Useful controls present in the local contract

- Tenant membership and document-owner checks; operations access still requires an explicit tenant ID.
- Opaque UUIDv4-shaped document identifiers, with a stated requirement for a trusted CSPRNG generator.
- Allowlisted MIME types, a 10 MiB declared-size ceiling, filename validation, and a 5–15 minute TTL range.
- Idempotency binding checks actor, tenant, document, filename, media type, size, and idempotency key.
- Public responses deliberately omit an upload URL and object key.

## Blocking gaps

1. The function accepts `loadExistingIntent` but has no persistence/save callback. A newly generated intent is not stored by this module, so replay protection is not established by this code alone.
2. There is no R2/object-storage upload, signed URL generation, upload completion/finalization, nonce-consumption, or server-side proof that uploaded bytes match declared size and media type.
3. MIME and size are client-declared metadata; this contract does not inspect file signatures or actual uploaded bytes.
4. `createIntentId` and `createNonce` are injected dependencies. The module validates their shape, not that the generators are cryptographically secure.
5. Tests use in-memory Maps and synthetic identities. They explicitly verify that the response has no URL or object key and that the route is not an upload path. They do not prove persistence, R2 tenant isolation, signed-link safety, malware scanning, or a complete upload lifecycle.

## Decision

**Do not describe this as document upload or enable it in the customer portal.** At most, it is a local upload-intent validation contract. A real implementation needs atomic D1 persistence for idempotency, cryptographically secure identifiers/nonces, short-lived tenant-bound storage authorization, byte-level validation, one-time completion/consumption, private-object isolation, malware/content scanning policy, and authenticated end-to-end tests against isolated D1/R2 resources.
