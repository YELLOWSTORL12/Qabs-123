# QABS Unified App — Security and Integration Review

**Review scope:** `apps/qabs-platform` on `integration/merge-seven-repositories`  
**Review mode:** Read-only source inspection. No production, Cloudflare, Shopify, DNS, payment, or customer-data changes.

## Confirmed current architecture

- The unified React app is currently based on the `-qwer` application tree.
- The frontend renders the public landing page, customer portal, store builder, billing, admin view, template hub, and shared modals from a single `App.tsx` layout.
- Authentication requests are sent to the Express API at `/api/auth/login`, `/api/auth/register`, and `/api/auth/logout`.
- The backend exposes `GET /api/auth/session` for server-authoritative session identity.
- The current backend persists to a local JSON file. It is not yet a Cloudflare Workers/D1 adapter.
- The frontend still initializes business entities from `mockData.ts` and keeps many mutations in React state/local storage. These are preview behaviors, not durable multi-tenant operations.

## Security findings to resolve before staging acceptance

### 1. Admin verification does not hydrate the authenticated identity

`AdminGuardModal.tsx` posts a manually entered bearer token to `/api/admin/status`. On success it calls the modal's `onSuccess` callback, but it does not fetch `/api/auth/session` or update the React user identity from the server response.

The layout derives admin visibility from `user.role === 'super_admin'`. Therefore, a successful admin status response alone does not establish the client-side identity used by the layout. The flow needs one consistent server-authoritative session hydration step and an explicit role check before showing admin navigation.

**Acceptance criteria**
- Validate the bearer token against the backend.
- Fetch `/api/auth/session` using that same token.
- Accept only `admin` or `super_admin` roles for admin UI.
- Persist only the validated session token; never accept a role from a form field or browser storage.
- On any failed or unavailable request, remain blocked and return to a non-admin view.
- Add tests for customer, staff, admin, expired, malformed, and missing tokens.

### 2. Preview data is still mixed into the application state

`AppContext.tsx` initializes users, stores, products, orders, tickets, subscriptions, invoices, and other records from `mockData.ts`. Many actions optimistically update React state and issue best-effort API calls whose failures are swallowed.

**Acceptance criteria**
- Introduce a typed API/repository boundary.
- Separate preview fixtures from production/staging data providers.
- In staging mode, show API failures instead of silently presenting local state as saved.
- Do not mark invoices, refunds, subscriptions, balances, or payment activation as successful based only on local state.
- Load tenant-owned data from authenticated APIs and verify tenant ownership server-side.

### 3. Backend runtime is not yet Cloudflare-native

`server.ts` uses Express and local filesystem JSON persistence. The current implementation cannot be treated as a Cloudflare Worker/D1 deployment artifact.

**Acceptance criteria**
- Define Worker-compatible route handlers and typed bindings separately from the Express adapter.
- Map each entity to an explicit D1 schema and migration.
- Keep R2 for documents/artifacts only where appropriate.
- Validate migration order, foreign keys, tenant boundaries, and rollback before moving any data.
- Keep existing D1 databases separate until a reviewed migration plan explicitly authorizes consolidation.

### 4. End-to-end acceptance remains incomplete

The current CI verifies dependency installation, TypeScript, Vite production build, and the existing security/formation test suite. It does not establish the full customer journey or real integration readiness.

**Required E2E scenarios**
1. Register and sign in as a customer.
2. Refresh the page and restore the server session.
3. Submit a formation request and reload it from the API.
4. Create a store as draft and verify it is tenant-scoped.
5. Confirm a second tenant cannot read or mutate the first tenant's store.
6. Submit a store for review; confirm payment/domain activation remain manual and blocked until approved.
7. Verify customer, staff, and admin route boundaries.
8. Confirm logout invalidates the session and protected requests fail.

## Recommended implementation order

1. Fix server-authoritative session hydration and admin role handling.
2. Add the typed API/repository boundary and remove silent-success preview mutations from staging paths.
3. Add tenant-isolation and authentication integration tests.
4. Add the Worker/D1 adapter as a separate runtime target; retain Express only as a local adapter.
5. Add Playwright E2E coverage and run all acceptance scenarios in isolated staging.
6. Only after evidence review, request separate authorization for staging deployment. Production remains out of scope.

## Explicitly not performed

- No PR merge.
- No production deployment or live theme changes.
- No Cloudflare resource, D1, R2, Worker, or DNS modifications.
- No Shopify checkout, payment gateway, Stripe, or MyFatoorah changes.
- No data deletion, migration, or customer-data export.
