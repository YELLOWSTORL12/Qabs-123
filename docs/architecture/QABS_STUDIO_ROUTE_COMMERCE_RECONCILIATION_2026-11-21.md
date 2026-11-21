# QABS Studio route and commerce-source reconciliation — 2026-11-21

## Confirmed route composition in main
The qabs-stores `workspaceGateway` currently serves the standalone `/stores-v2/*` application and also rewrites `/studio/*` to the STUDIO Worker's `/workspace/*` routes. It injects a merchant iframe route into the existing workspace JavaScript when the authenticated workspace shell loads.

The injected route mapping is:
- `#/stores` -> `/stores-v2/full`
- `#/stores/demo-ui` -> `/stores-v2/demo-ui`
- `#/stores/manage` -> `/stores-v2/my-stores`
- `#/stores/overview` -> `/stores-v2/overview`
- `#/stores/products` -> `/stores-v2/products`
- `#/stores/inventory` -> `/stores-v2/inventory`
- `#/stores/orders` -> `/stores-v2/orders`
- `#/stores/customers` -> `/stores-v2/customers`
- `#/stores/appearance` -> `/stores-v2/store-design`
- `#/stores/settings` -> `/stores-v2/settings`
- `#/stores/domains` -> `/stores-v2/domains`

The main `/stores-v2/full` response embeds `https://demo.qabs1.store/?preview=stores` in a sandboxed iframe. The separate `demo-ui` tab explicitly warns that its data and operations are simulated and are not saved to the portal. Therefore this full-screen route is a visual/demo surface, not evidence of a production-ready merchant control plane.

## Existing merchant API contract in qabs-stores
The embedded `createStoreAPI` client uses same-origin requests with credentials:
- `GET /api/stores` — list stores for the signed-in merchant account.
- `GET /api/stores/:storeId/:resource` — read a validated store resource.
- `POST /api/stores` — create a store after obtaining `csrf` from `GET /api/me`.
- `POST /api/stores/:storeId/products` and `PUT /api/stores/:storeId/products/:productId` — save product data after obtaining CSRF.

The client validates store IDs, resource names, store name/slug/plan/template, and product fields before sending. The worker's identity helper validates the `qs_session` HttpOnly cookie, active session expiry, workspace session state, Origin and CSRF token on mutating methods. Store resource access is guarded by `owned(env,user,storeId)`, which queries the store by both store ID and owner ID.

## What the current merchant UI actually supports
The `stores-v2/app.mjs` UI reads:
- overview/analytics -> `overview`
- products/inventory -> `products`
- orders -> `requests` (purchase inquiries, explicitly not confirmed paid orders)
- customers -> `customers` (approved inquiry customers, not proof of paid purchases)
- domains -> `domains`
- apps/payments -> `integrations` (requests, not proof of live integration or payment activation)
- shipping/settings -> `settings`

The same UI explicitly marks editing as unavailable for multiple sections. Pages are not separately connected, discounts are not verified as an implemented system, and shipping carrier connection is not asserted. These should not be presented as complete functional modules.

## Important separation: two store data models
There are two distinct APIs in the repository and they must not be conflated:
1. Merchant commerce API in qabs-stores: `/api/stores`, with `qs_session`, owner-scoped `qs_stores` data and resource endpoints.
2. Workspace project-store API in qabs-digital-portal-staging: `/api/workspace-stores?workspace_id=...`, with project/workspace membership, project store profiles and links. Its projection says `publication_state: not_implemented`, `published: false`, `operational_commerce_migrated: false`, and `setup_preferences_only: true`.

The React Studio API client currently targets the second family under `/studio/api`; it does not call the merchant `/api/stores` API. A migration/adapter must explicitly map identities and ownership across these systems; simply swapping API URLs would be unsafe.

## Safe consolidation decision
- Keep one customer-facing Studio shell and route all merchant sections inside it.
- Do not embed the external demo.qabs1.store iframe as the final live store-management interface.
- Preserve the qabs-stores merchant API and its owner/CSRF/session checks.
- Choose and document one canonical store identity and a verified linkage between workspace project stores and merchant commerce stores before merging lists or enabling mutations.
- Keep inquiry records distinct from paid orders; keep integration requests distinct from active payment gateways.
- Label incomplete capabilities honestly; no simulated checkout, local mock data or demo iframe should be represented as live operations.
- No source code, data, Worker, DNS, Shopify, payment or production configuration was changed during this source review.
