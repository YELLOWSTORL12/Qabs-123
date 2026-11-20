# Cloudflare Isolated Commerce Preview Worker — 2026-11-07

## Deployment

Following explicit user approval, created a new isolated Worker:

- Worker: `qabs-commerce-tenant-isolation-preview-20261107`
- URL: https://qabs-commerce-tenant-isolation-preview-20261107.qabs1store.workers.dev
- Commerce source: current `qabs-stores` Worker module bundle (19 modules) copied to this new Worker; the three modules that use global outbound `fetch` now import a preview-only stub that rejects external network calls.
- Compatibility date: `2026-10-15`.
- D1 binding: `DB` → `qabs-commerce-tenant-isolation-preview-20261107`
- D1 UUID: `2d25e890-671a-4a32-91da-69446f7fef27`
- Additional plain-text binding: `APP_ORIGIN` set to this Worker’s workers.dev URL.
- Settings read-back confirms these are the only two bindings.
- Secrets: none.
- R2, KV, service bindings: none.
- Custom routes: none.
- workers.dev: enabled; preview URLs disabled.
- No cron trigger or scheduled handler configured.

No production binding or secret was copied. In particular, no `ADMIN_EMAIL`, Shopify, Stripe, Resend, Telegram, or domain-registrar credentials were added. The Worker is not connected to the production `qabs-stores` D1, production R2, `qabs-digital-portal-staging`, formation Worker, or any production hostname.

## Runtime checks

Live HTTP requests against the deployed Commerce Worker:

- `GET /health`: HTTP 200; `ok=true`, `service=qabs-stores`, `release=staging-0.8`, `productionReady=false`.
- `GET /api/stores` without a session: HTTP 401 with `authentication_required`; no store data returned.
- `GET /api/config`: HTTP 200; confirms `authenticationReady=false`, `uploadsReady=false`, `subscriptionPaymentReady=false`, `storefrontCheckoutReady=false`, `customDomainsReady=false`, `domainPurchaseReady=false`, `domainAvailabilityReady=false`, and `partnershipFinancialReady=false`.

The earlier read-only diagnostic harness on this same Worker/D1 pairing passed 10/10 tenant SQL checks in Cloudflare runtime before it was replaced by the full Commerce source bundle. Those 10 checks covered tenant store/product scope, cross-tenant store/product/buyer-draft/service-request denial, and positive access to tenant B's own draft/request. The diagnostic route was removed during the replacement; its results remain historical evidence only.

## Egress and integration isolation

- The source modules containing global outbound HTTP calls (`worker.mjs`, `shopify-invoices.mjs`, and `alerts.mjs`) import `blockedFetch` from a new `preview-network.mjs`; this throws `external_network_disabled_in_preview` instead of making network requests.
- No provider secrets or service bindings are present.
- `IDENTITY_LINK_ENABLED` is absent, so cross-Worker account linking is not enabled.
- R2 is not bound, so uploads, backups, and document storage paths remain unavailable.
- Shopify billing/checkout, Stripe, email, Telegram, and registrar workflows are not configured and must remain untested against live providers.

## Scope and limitations

This is the actual Commerce Worker source running in an isolated Cloudflare Worker with a dedicated preview D1. It is **not** a production deployment and does not have the production resources, secrets, or service bindings.

Cloudflare runtime checks so far confirm D1 connectivity, unauthenticated API rejection, and disabled integration readiness. Authenticated cross-tenant session-cookie/CSRF requests against the full deployed Commerce Worker remain outstanding. The separate local actual-handler HTTP harness passed 13/13 synthetic tests; the earlier Cloudflare read-only diagnostic harness passed 10/10 SQL isolation checks.

No production Workers, D1 databases, routes, DNS, secrets, Shopify settings, payments, customer data, or published storefront assets were changed. The dedicated D1 is attached only to this new preview Worker.
