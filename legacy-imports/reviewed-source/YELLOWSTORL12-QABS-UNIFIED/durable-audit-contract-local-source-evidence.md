<!-- Imported as review-only source evidence on 2026-11-20 from YELLOWSTORL12/QABS-UNIFIED@agent/local-contract-ci-audit-20261109. Not runtime code, not a release clearance, and not evidence of a durable provider integration. -->

# Provider-neutral durable-audit contract — local only

Status: **LOCAL CONTRACT / NOT DURABLE / NOT A RELEASE CLEARANCE**.

This artifact defines the minimum event shape and integrity expectations for a future durable audit boundary. The implementation in `source/audit/local-contract.mjs` is an in-memory fixture only: it does not write D1/R2, contact Cloudflare or another provider, expose a route, or prove crash recovery.

## Contract

- Events are allowlisted to actor, tenant, action, outcome, revision, correlation ID, timestamp, and an internal previous-hash link.
- Payloads, secrets, raw tokens, payment data, provider references, object keys, bytes, and customer content are rejected or excluded.
- Events are append-only in the fixture; returned values are frozen and callers cannot edit the stored event through the returned projection.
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
