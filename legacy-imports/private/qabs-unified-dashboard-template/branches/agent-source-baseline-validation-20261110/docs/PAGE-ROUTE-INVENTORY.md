# QABS page and route inventory

**Date:** 2026-11-10  
**Scope:** static inventory from the restored source snapshot  
**Confidence:** source-level only; runtime routing is not verified

This document separates page shells, API route families, and explicit disabled/readiness paths. It is not a claim that every route is currently deployed or reachable.

## Page shells and assets

### Dashboard Worker (`dashboard/worker.mjs`)

- Public shell: `/`, `/dashboard`, `/login`, `/signup`
- Console assets: `/app.css`, `/app.js`
- Merchant shell/assets: `/merchant`, `/merchant/`, `/merchant.js`, `/merchant.css`
- Workspace alias: `/workspace` and `/workspace/*`; the Worker maps this alias to the configured application base path.
- Studio compatibility: `/studio` and `/studio/*` redirect to the workspace form for non-API GET/HEAD requests.
- Health/config: `/health`, `/api/config`
- Page/module families present in the source: services, requests, formation details/documents, identity proof, security, settings, team, projects, stores, store links, workspace files, AI credits/studio, templates, catalog and merchant bridge.

### Formation Worker (`formation/formation-worker.mjs`)

- Formation shell: `/studio/formation` and `/studio/formation/`
- Workspace compatibility alias: `/workspace/formation` and `/workspace/formation/`
- Formation assets: `/studio/formation.css`, `/studio/formation.js`
- The Worker serves GET/HEAD only and redirects the legacy studio path to the workspace path.

### Commerce Worker (`commerce/worker.mjs`)

- Static assets: `/assets/*`
- Health: `/health`
- The commerce UI is supplied by `commerce/ui.mjs`; the source is separate from the dashboard Worker and requires an explicit gateway/configuration to be reachable.

## Public API families

### Dashboard

- `/api/auth/*`: registration, login, logout and linked authentication modules.
- `/api/config`, `/api/me`, `/api/health`-style readiness paths.
- `/api/requests`, `/api/requests/:id`, `/api/requests/:id/submit`, `/api/requests/:id/messages`, `/api/requests/:id/status`.
- `/api/formation-selections`; checkout/documents/owners paths are guarded when the feature is not enabled.
- `/api/services/*`, `/api/settings/*`, `/api/formation-documents`, `/api/store-drafts`, `/api/store-content/*`.
- Conditional module families: projects, team, workspace files, stores, store links, console/admin, AI credits, identity and security.

### Commerce

- Read-only discovery: `/api/service-catalog`, `/api/marketplace/stores`, `/api/marketplace/products`, `/api/marketplace/products/:id`, `/api/catalog/categories`.
- Buyer state: `/api/buyer/favorites`, `/api/buyer/favorites/:id`, `/api/buyer/cart`, `/api/buyer/cart/:id`, `/api/buyer/checkout`.
- Service journeys: `/api/service-portals/*`, `/api/service-requests/*`, `/api/store-service-packages*`.
- Product/catalog journeys: `/api/product-catalog*`, `/api/checkout-orders*`, `/api/cart-groups*`.
- Provider-adjacent journeys: `/api/shopify-invoices*`, `/api/shopify/webhooks`, `/api/platform-billing*`, `/api/payment-readiness`.
- Operations/admin: `/api/admin/alerts*`, `/api/admin/operations*`, `/api/admin/service-requests`, `/api/admin/shopify-integration`, `/api/admin/categories*`.
- Store/domain/account support: `/api/stores/:id/*`, `/api/account`, `/api/account/files`, `/api/references/*`, `/api/order-drafts*`, `/api/identity-link*`.

## Explicit non-ready behavior observed in source

- Checkout and payment paths return guarded or readiness responses rather than proving a charge.
- Catalog and marketplace responses include `checkoutReady:false` in the restored source.
- Domain paths model ownership verification and routing as separate stages; they do not grant DNS or routing permission.
- Scheduled commerce tasks include alerts/cleanup/operations maintenance; a schedule is not evidence that the Worker is safely deployed.

## Verification plan for every page family

1. Confirm the intended Worker, base path, and isolated environment.
2. Run the local syntax check and unit/integration tests.
3. Deploy only to a new isolated non-production Worker after configuration review.
4. Exercise GET/HEAD page shells and authenticated API paths with synthetic tenants.
5. Record status, headers, data-store used, and cross-tenant denial evidence.
6. Keep payment and Shopify tests in official sandbox/development stores only.
7. Do not mark a family PASS from source inspection alone.
