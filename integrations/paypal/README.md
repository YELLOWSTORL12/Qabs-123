# QABS PayPal Sandbox adapter

This is an isolated server-side adapter scaffold. It is **not wired into the active
staging Worker or the QABS UI**, and it does not enable payments by itself.

## Scope
- QABS service invoices/subscriptions only (first integration stage).
- PayPal Sandbox by default. Live mode is selected only when
  `PAYPAL_ENV=live`; do not set that in staging.
- Customer-owned Shopify/store payments are out of scope. Those require a
  separate PayPal Commerce Platform / partner onboarding design.

## Cloudflare secrets
Set these directly as Worker secrets; never commit them or paste them into chat:
- `PAYPAL_CLIENT_ID`
- `PAYPAL_CLIENT_SECRET`
- `PAYPAL_WEBHOOK_ID` (after creating a webhook subscription for the Sandbox app)

Optional Worker variable:
- `PAYPAL_ENV=sandbox`

## Required integration contract before routing traffic
The caller must:
1. Require a valid QABS session and CSRF protection for browser-initiated writes.
2. Resolve invoice/quote from server-side storage and enforce owner/tenant access.
3. Pass only the trusted quote to `createPayPalOrder`; never accept browser amount.
4. Persist the PayPal order ID and idempotency key before returning approval data.
5. On capture, re-check order and invoice ownership, then call
   `capturePayPalOrder` server-side.
6. Mark paid only when a capture is `COMPLETED` and
   `isCompletedCapture` confirms exact amount/currency.
7. Verify every webhook with `verifyPayPalWebhook` before processing it;
   deduplicate event IDs and make handlers idempotent.
8. Keep raw provider errors and credentials out of browser responses/logs.

## Exports
- `createPayPalOrder(env, { quote, invoiceId, idempotencyKey })`
- `capturePayPalOrder(env, { orderId, idempotencyKey })`
- `verifyPayPalWebhook(env, request, event)`
- `isCompletedCapture(capture, expected)`
- `paypalMode(env)`

## Current status / blockers
- Adapter code added on an isolated feature branch only.
- No active Worker deployment, bindings, secrets, webhook subscription,
  database schema, UI changes, or live payment actions were made.
- Before staging activation, the active Worker source and route/auth/session
  model must be inspected; then add D1 persistence for order attempts and
  webhook event IDs, tests for tenant isolation/idempotency/signature failure,
  and staging-only routes.
- Do not deploy until the Worker compatibility and security review passes.
