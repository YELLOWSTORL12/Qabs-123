# Local subscription-admin contract

This is an independent local contract for an admin/subscription surface. It contains no route, provider, payment collection, invoice creation, R2/D1/Cloudflare binding, migration, or external persistence.

## Scope

- owner/manager may inspect and cancel a subscription for a tenant they administer.
- operations may inspect an explicitly named tenant and perform operational state transitions.
- member, staff, and viewer are not subscription-admin actors.
- the projection is allowlisted: subscription ID, tenant, synthetic plan code, status, revision, period end, cancellation flag, and timestamps only.
- provider customer IDs, payment method IDs, API keys, tokens, URLs, bytes, and secrets are rejected or omitted.

## Synthetic transition matrix

- `trialing -> active | canceled`
- `active -> past_due | canceled`
- `past_due -> active | canceled`
- `canceled` is terminal

Activation and `past_due` changes are operations-only. Tenant administrators may cancel. Every transition requires an exact expected revision; stale input returns `STALE_REVISION`. The revision is a local opaque token, not a durable CAS claim.

## Pre-RC gates

A real subscription surface still needs a separate design for durable CAS, idempotency and retry-after-commit, entitlement consistency, provider retention/deletion, refund/chargeback handling, audit, and hosted E2E. This local package intentionally makes no payment or provider guarantee.
