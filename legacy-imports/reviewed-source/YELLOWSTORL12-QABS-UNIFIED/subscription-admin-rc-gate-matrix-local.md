# Local RC gate matrix — subscription/admin surface

This matrix is a review artifact only. It does not authorize billing, provider access, persistence, deployment, or production wiring.

## Local evidence

- PR #73 was read before testing; it is open, draft, unmerged, and `mergeable_state=clean`.
- The local regression suite passed 77/77.
- Synthetic probes covered 29 assertions across tenant scope, legacy role aliases, allowlists, invalid transitions, cross-tenant access, and stale revision.
- No route, billing, invoice, provider, R2, D1, Cloudflare, migration, or external persistence file is part of the local subscription contract.

## Gate matrix

| Gate | Local result | RC status | Required evidence before RC |
| --- | --- | --- | --- |
| Metadata-only projection | PASS | BLOCKED | Verify production response schemas contain no price, balance, provider ID, payment method, token, URL, bytes, or secret. |
| Tenant and actor scope | PASS | BLOCKED | Exercise authenticated route/session integration and cross-tenant denial with hosted E2E. |
| Session role compatibility | PASS | BLOCKED | Verify canonical `owner`/`manager` and legacy `staff`/`viewer` behavior against the deployed session lookup; member remains non-admin. |
| Transition matrix | PASS | BLOCKED | Bind every mutation to a durable state machine and audit trail. |
| Expected revision / CAS | PASS (pure local contract) | BLOCKED | Implement provider/database conditional writes and prove stale-write behavior under retries and races. |
| Idempotency | LIMITATION | BLOCKED | Add scoped durable idempotency and conflict/replay semantics; pure deterministic re-execution is not a replay guarantee. |
| Retry after commit | LIMITATION | BLOCKED | Define timeout-after-commit behavior and durable result recovery; do not solve with external storage in this local batch. |
| Entitlement consistency | NOT TESTED | BLOCKED | Define and test subscription-to-entitlement propagation and rollback. |
| Provider retention/deletion | NOT TESTED | BLOCKED | Obtain provider-specific retention/deletion guarantees and verify them without exposing provider metadata. |
| Billing/refunds/chargebacks | OUT OF SCOPE | BLOCKED | Separate approved design and sandboxed payment tests; no real collection. |
| Audit/observability | OUT OF SCOPE | BLOCKED | Define bounded, secret-free audit events and hosted verification. |
| Hosted CI/E2E | NOT TESTED | BLOCKED | Add required checks and tenant-isolation/race coverage in hosted CI. |

## Decision

The local contract is acceptable as a review fixture and is not an RC approval. Any gate marked `LIMITATION`, `NOT TESTED`, `OUT OF SCOPE`, blocks external integration. No merge, deploy, migration, provider activation, payment collection, R2/D1/Cloudflare binding, or production session wiring is authorized by this document.
