# Provider-neutral durable-audit contract — local only

> Imported as review-only reference from `YELLOWSTORL12/QABS-UNIFIED`, branch `agent/audit-ownkeys-failclosed-20261109`, source blob `b5f5fda5d3abd8740a1342651ebf94abcf989e02`.
>
> **Not production implementation, not durable logging, and not release clearance.** The source explicitly describes an in-memory fixture. It does not write D1/R2, call Cloudflare, expose a route, or prove crash recovery. This file is preserved for architectural review only; no runtime code or archive chunks are imported.

Status: **LOCAL CONTRACT / NOT DURABLE / NOT A RELEASE CLEARANCE**.

This artifact defines the minimum event shape and integrity expectations for a future durable audit boundary. The implementation in `source/audit/local-contract.mjs` is an in-memory fixture only: it does not write D1/R2, contact Cloudflare or another provider, expose a route, or prove crash recovery.

## Contract

- Events are allowlisted to actor, tenant, action, outcome, revision, correlation ID, timestamp, and an internal previous-hash link.
- Append requires an explicit actor-plus-tenant scope matching the event; missing or mismatched scope fails closed.
- The local action registry covers auth, tenant access, request transitions, admin permissions, data, billing, storage, and security policy events; unregistered actions fail closed until reviewed.
- Payloads, secrets, raw tokens, payment data, provider references, object keys, bytes, and customer content are rejected or excluded by the redaction boundary.
- Events are append-only in the fixture; public projections are frozen and omit the internal chain link so callers cannot edit or depend on it.
- Hash chaining detects tampering in the in-memory sample.
- The business mutation must not be repeated because an audit sink failed. A durable implementation must define transaction/outbox ordering and recovery explicitly.

## Required provider gate

Before this can be considered durable, an approved backend must demonstrate atomic ordering or an audited outbox, crash recovery, retention/access policy, redaction, integrity verification, replay semantics, and independent review. Until then, the audit gate remains **BLOCKED**.

## Local evidence

Run:

```text
node --test tests/audit/durable-audit-contract.test.mjs
```

This proves only the provider-neutral fixture behavior. It does not close durable audit, hosted logging, or production observability gates.
