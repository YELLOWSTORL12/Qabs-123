# Local admin/RBAC review — subscription contract

This is a local review artifact for the subscription-admin contract. It is not an admin route, session implementation, billing integration, persistence layer, or production approval.

## Inventory and boundary

- `packages/permissions/index.mjs` is the shared local authorization primitive.
- `packages/session-contract/index.mjs` defines the synthetic principal/session transport shape; this review does not change session lookup or cookie transport.
- `services/subscriptions/admin-contract.mjs` is the only subscription-admin runtime contract in this batch.
- No subscription-admin route, provider adapter, payment collection, invoice path, D1/R2 binding, Cloudflare binding, migration, or external persistence is included.

## Role matrix

| Principal | Same-tenant inspection | Cancel | Operational activation / past_due | Cross-tenant access |
| --- | --- | --- | --- | --- |
| owner | PASS | PASS | OUT OF SCOPE / forbidden | NOT TESTED in hosted route; local contract rejects |
| manager | PASS | PASS | OUT OF SCOPE / forbidden | NOT TESTED in hosted route; local contract rejects |
| member | OUT OF SCOPE / forbidden | OUT OF SCOPE / forbidden | OUT OF SCOPE / forbidden | LIMITATION: route integration is absent |
| staff alias | OUT OF SCOPE / forbidden | OUT OF SCOPE / forbidden | OUT OF SCOPE / forbidden | LIMITATION: route integration is absent |
| viewer alias | OUT OF SCOPE / forbidden | OUT OF SCOPE / forbidden | OUT OF SCOPE / forbidden | LIMITATION: route integration is absent |
| operations | PASS with explicit tenant | OUT OF SCOPE / operational contract only | PASS | NOT TESTED in hosted route; local contract requires explicit tenant |

`staff` and `viewer` normalize to the canonical `member` capability in the shared permissions layer, but they do not inherit owner/manager subscription-admin privileges.

## Findings

- Allowlist validation rejects price, balance, provider/customer IDs, payment method IDs, API keys, secrets, and unknown fields before projection.
- Tenant authorization is evaluated against the record tenant; a tenant administrator cannot project or transition another tenant's record.
- Every transition requires exact `expectedRevision`; stale input is a local `STALE_REVISION` conflict.
- The local function is deterministic but has no durable idempotency key store, replay record, or retry-after-commit recovery. These remain RC blockers.
- No route or persistence seam exists to claim production behavior. Hosted session/route integration, audit, entitlements, provider retention/deletion, billing/refunds, and hosted CI/E2E remain untested or out of scope.

## Decision

The local admin/RBAC contract is reviewable as a synthetic fixture. It is not an RC approval and must not be wired to billing, providers, production sessions, routes, R2, D1, Cloudflare, or external persistence until every blocking gate is closed.
