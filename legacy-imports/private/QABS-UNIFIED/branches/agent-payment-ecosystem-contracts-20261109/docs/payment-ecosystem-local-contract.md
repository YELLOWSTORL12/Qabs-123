# Payment Ecosystem — provider-neutral local contract

Status: **LOCAL SYNTHETIC CONTRACT / NOT A PAYMENT ACTIVATION / RC BLOCKED**.

## Confirmed gap and scope

The `develop` baseline and PRs #53–#79 contain a banking-method metadata route, subscription-admin metadata, and local payment-related documentation, but no provider registry, payment-intent/session contract, webhook verification boundary, or refund contract. No live adapter, provider credential, card data, checkout mutation, or payment transaction was added here.

This change adds only a provider-neutral boundary and a fake in-memory provider for deterministic tests. The fake provider never calls a network, creates a charge, stores card data, or represents account eligibility.

## Contracts

- `PaymentProviderRegistry` requires an explicit adapter and exposes only key, display name, capabilities, session creation, webhook verification, and refund methods.
- Payment intents validate tenant scope, amount in minor units, currency, provider key, and an idempotency key. Unknown fields, accessors, and card-like fields fail closed.
- The idempotency seam replays an exact request and rejects a conflicting request. `InMemoryPaymentStore` is test-only and is not a durable guarantee.
- Webhook verification is provider-injected; the normalized event is allowlisted. The fake provider uses a test-only HMAC secret and has no external network.
- Refunds are bounded by captured amount and remain `pending`; no provider call is made by the contract.

## Provider status matrix

| Provider/platform | Account status / eligibility | Integration in this repository | Sandbox availability | Evidence / decision |
| --- | --- | --- | --- | --- |
| Shopify Payments | NOT TESTED | NOT AVAILABLE in inspected branches and develop | NOT TESTED | No Shopify account-status tool or payment adapter was used; do not infer eligibility. |
| MyFatoorah | NOT TESTED | NOT AVAILABLE | NOT TESTED | No adapter, credentials, or reliable sandbox connection found. |
| Stripe | NOT TESTED | NOT AVAILABLE | NOT TESTED | No adapter or verified sandbox connection found; no keys requested. |
| PayPal | NOT TESTED | NOT AVAILABLE | NOT TESTED | No adapter or verified sandbox connection found; no keys requested. |
| Payoneer | NOT TESTED | NOT AVAILABLE | NOT TESTED | No adapter or verified sandbox connection found; no keys requested. |
| Synthetic fake provider | OUT OF SCOPE for account eligibility | AVAILABLE as local test adapter only | AVAILABLE locally only | 6/6 local tests; no network, keys, cards, charge, refund, or account claim. |

`NOT AVAILABLE` means no implementation or approved connection was found in the inspected repository/branches; it does not mean the provider lacks a product. `NOT TESTED` means account or sandbox state was not established.

## Evidence and gates

- Local command: `node --test tests/payment/payment-contract.test.mjs`.
- This contract does not prove hosted CI, staging isolation, durable persistence, provider account eligibility, provider sandbox behavior, browser E2E, or production readiness.
- Before any external provider work, verify isolated staging, provider-specific sandbox credentials supplied by the owner, webhook endpoint isolation, redacted logs, durable idempotency, replay protection, audit/outbox ordering, refund/chargeback policy, and rollback.
- Real payment collection, live webhooks, account changes, DNS, secrets, Cloudflare writes, Production Migration/Deploy, merge, and checkout/theme changes remain out of scope.
