# Shopify sync/webhook — provider-neutral local contract

Status: **LOCAL SYNTHETIC CONTRACT / NO SHOPIFY CONNECTION / RC BLOCKED**.

## Confirmed gap

The inspected `develop` tree and PRs #53–#82 contain no Shopify sync registry, webhook verification boundary, or durable sync-event idempotency contract. This change adds only a local seam; it does not call Shopify, use an access token, read shop data, or mutate products/orders.

## Contract

- Verify Shopify-style HMAC-SHA256 signatures over the raw body using an injected test key. The key is never returned or persisted.
- Normalize only the tenant-scoped event envelope: shop domain, topic, resource ID, action, time, idempotency key, and payload digest.
- Reject accessors, unknown fields, credentials, raw payload storage, unsupported actions, invalid domains, and invalid topics.
- Accept events with tenant/shop/event scoping; replaying the same fingerprint is idempotent and a conflicting fingerprint returns `SYNC_EVENT_CONFLICT`.
- Tenant/shop/event keys use an unambiguous encoded tuple. This is a local in-memory key-format change, not an external migration. Acceptance alone does not verify HMAC; the caller must verify first.
- `InMemoryShopifySyncStore` is test-only. It does not prove durable persistence, crash recovery, Shopify delivery semantics, or production tenant isolation.

## Evidence

- Local Shopify contract tests: 4/4 passed.
- Existing payment contract tests on the base branch: 7/7 passed.
- Syntax checks passed.
- No network, Shopify access token, provider secret, customer data, card data, live webhook, write, DNS, Cloudflare, or production action.

## Not tested

Shopify account status, webhook delivery, API version behavior, access-token scopes, retry headers, live product/order sync, external sandbox, hosted CI for this new contract, Browser E2E, and durable outbox/reconciliation remain `NOT TESTED` or `BLOCKED`.
