# QABS Studio UI parity inventory — 2026-11-21

## Compared sources
- Root React app: `src/App.tsx`, `src/context/AppContext.tsx`, `src/components/PortalView.tsx`, `src/components/StoreBuilderView.tsx`.
- Same-origin API client: `src/services/studioApi.mjs`.
- API boundary: `docs/architecture/STUDIO_API_CLIENT_BOUNDARY.md`.
- Store gateway: `infrastructure/cloudflare/workers/qabs-stores/workspace-gateway.mjs`.
- Store worker and feature handlers: `infrastructure/cloudflare/workers/qabs-stores/worker.mjs`.
- Store project API: `infrastructure/cloudflare/workers/qabs-digital-portal-staging/workspace-stores.mjs`.

## Parity matrix

| Capability | Existing source | Current evidence / limitation | Studio target |
|---|---|---|---|
| Workspace overview | `PortalView` overview tab | UI reads local AppContext/demo records | Rebuild summary from authenticated workspace APIs only |
| Store list and selection | `PortalView`, store gateway | UI demo scope is not a server security boundary; gateway has a separate stores-v2 app | Show only API-authorized workspace stores |
| Create store | `PortalView`, store draft APIs | Keep draft/review lifecycle; do not publish automatically | Draft creation only after auth, CSRF and tenant tests |
| Store design/templates/pages | `StoreBuilderView`, AppContext | Local state and mock templates/pages | Preserve as design capability; persist only through verified store-scoped APIs |
| Products/inventory | `PortalView`, store commerce worker assets | Existing UI functionality is broad; persistence/auth contract must be traced before wiring | Preserve feature coverage; do not imply live data until API mapping verified |
| Orders/customers | `PortalView` | Checkout handler in React is explicitly simulated and writes demo order state | Read-only/disabled until authoritative commerce API and payment boundary are confirmed |
| Discounts/shipping/domains/apps | `PortalView` | UI controls exist; live integration and server contract not proven by UI source | Keep visible only where backed by verified endpoints; otherwise mark unavailable/in preparation |
| Analytics/settings/staff/admin | `PortalView` and `AppContext` | Demo state and UI role checks are not server authorization | Require server RBAC and tenant-scoped APIs |
| Authentication/session | `studioApi.mjs` | Same-origin HttpOnly cookie, CSRF bootstrap; client deliberately not connected to AppContext | Retain exact session/CSRF model; no localStorage tokens |
| Workspace-store API | `workspace-stores.mjs` | Requires authenticated user and active workspace membership; unauthenticated 401 does not prove feature flag or successful owner isolation | Test with authorized synthetic accounts before wiring |

## Confirmed architectural risks
1. Root React app state is demo/local state; it is not an authoritative multi-tenant persistence layer.
2. UI-level owner/staff filtering in `PortalView` and `StoreBuilderView` is explicitly not a security boundary.
3. The StoreBuilder checkout is simulated and must not be represented as real payment processing.
4. The separate `studioApi.mjs` is intentionally not wired into AppContext pending authenticated E2E and tenant/store ownership tests.
5. The stores-v2 gateway serves a separate stores app. Its current teal/green shell is not the approved QABS navy/gold Studio identity, and it must not become a second customer dashboard.
6. The active Cloudflare Pages Studio source ref still needs recovery; do not overwrite its project or production routes.

## Implementation sequence
1. Recover the exact active Studio source ref and inventory its Home/Stores shell.
2. Trace every existing store capability to its authoritative Worker/API and data store.
3. Implement one shared Studio shell and map Home/Stores routes without removing existing capabilities.
4. Connect only verified read endpoints first; add mutations only after CSRF, authorization and two-tenant/two-store isolation tests.
5. Run build, route, responsive, API-contract and security tests on a new isolated preview.
6. Request separate approval before production promotion.

## Not performed in this inventory
No application source files, customer records, databases, Worker routes, DNS, Shopify theme/checkout, billing, or payment configuration were changed.
