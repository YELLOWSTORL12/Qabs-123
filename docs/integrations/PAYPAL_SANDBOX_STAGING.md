# QABS PayPal Sandbox integration — staging only

## Scope
This change adds an isolated server-side PayPal Checkout core for QABS-owned service invoices/subscriptions. It does not enable PayPal for customer-owned Shopify stores or act as a PayPal marketplace. Merchant onboarding/partner approval is a separate project.

## Included
- Sandbox-only API host and OAuth client-credentials flow.
- Server quote input contract; the browser must never choose the amount.
- PayPal order creation and capture with request idempotency headers.
- Webhook signature verification against the configured webhook ID.
- A readiness helper that does not reveal secret values.
- Mocked unit tests; no live PayPal credentials or network calls.

## Not included / intentionally blocked
- No route registration or UI button.
- No D1 schema or payment ledger.
- No session, CSRF, tenant, invoice, or quote repository adapter.
- No webhook event persistence/deduplication.
- No deployment, Worker binding change, DNS change, production configuration, or live payment.
- No Shopify merchant payouts or third-party merchant accounts.

## Required before route integration
1. Confirm the active staging Worker source and its deployment/build pipeline.
2. Restore/verify an isolated staging D1 binding and create a payment ledger with unique provider order, capture, webhook-event, and idempotency keys.
3. Implement routes that authenticate the QABS session, enforce same-origin CSRF, and resolve invoice/quote server-side with tenant ownership checks.
4. Persist order creation before returning approval URL; make retries idempotent.
5. On capture, reconcile PayPal order ID, invoice reference, currency, and exact amount against the stored quote. Mark paid only on server-confirmed COMPLETED capture.
6. Verify webhook signatures with PayPal and deduplicate event IDs before applying state transitions.
7. Test failure, duplicate, replay, cross-tenant, expired-session, and mismatched-amount cases with Sandbox accounts.
8. Add a visible Sandbox label and prevent production host/configuration from being accepted by staging.

## Cloudflare secrets (add directly in the staging Worker secret store)
- `PAYPAL_CLIENT_ID`
- `PAYPAL_CLIENT_SECRET`
- `PAYPAL_WEBHOOK_ID`
- Optional `PAYPAL_MODE=sandbox`

Never commit credentials or paste them into chat. Do not configure production credentials.

## Important deployment finding
At the last verified inspection, the active staging Worker version had no bindings. Do not deploy this module or attach payment routes until the actual active Worker source, bindings, auth middleware, and D1 schema have been reconciled. This PR is a reviewable implementation component, not an enabled payment integration.
