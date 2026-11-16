# QABS API Contract Map — Staging Read-only Audit

Date: 2026-11-16
Branch: `unified-template-preview-20261116`

## Decision

Do **not** connect the React workspace to `qabs-auth-staging-20261115` and `qabs-stores-acceptance-preview` using the current `src/services/qabsApi.ts` contract.

The existing client assumes:
- generic `/api/auth/session`, `/api/auth/profile`, `/api/formations`, `/api/stores`, `/api/subscriptions`, `/api/notifications`, `/api/support/tickets` paths;
- a Bearer token in `sessionStorage`;
- a response containing a session token.

Those assumptions do not match the verified acceptance-preview API.

## Verified staging topology

| Component | Verified configuration | Meaning |
|---|---|---|
| `qabs-auth-staging-20261115` | D1 binding `DB`; `APP_ENV` and `APP_ORIGIN`; secret bindings are present but values were not read | Separate auth API |
| `qabs-stores-acceptance-preview` | D1 binding `DB`; `APP_BASEPATH=/studio`; `APP_ORIGIN=https://qabs-stores-acceptance-preview.qabs1store.workers.dev` | Studio application API |
| `qabs-unified-workspace-staging` | Service binding `API` → `qabs-stores-acceptance-preview` | Existing internal service bridge |

The acceptance worker has its own auth lifecycle and uses an HttpOnly cookie named `__Host-qdp_session`, SameSite=Strict, plus a CSRF value returned by `GET /studio/api/me` for authenticated mutations. It is not a Bearer-token API.

## Read-only endpoint probes

All probes were GET requests; no account, store, request, invoice, or payment data was created or changed.

| Endpoint | Observed result |
|---|---|
| Auth staging `/healthz` | 200; status `ok`, environment `staging` |
| Auth staging `/api/v1/health` | 200; status `ok`, environment `staging` |
| Auth staging `/api/v1/auth/me` without session | 401 `UNAUTHENTICATED` |
| Acceptance preview `/studio/api/me` without session | 401 `authentication_required` |
| Acceptance preview `/studio/api/config` | 200; configuration returned |
| Acceptance preview `/studio/api/workspace-store-options` without session | 401 |
| Acceptance preview `/studio/api/workspace-stores` without session | 401 |
| Acceptance preview `/studio/api/project-workspaces` without session | 401 |
| Acceptance preview `/studio/api/requests` without session | 401 |
| Acceptance preview `/studio/api/services/catalog` without session | 401 |
| Acceptance preview `/studio/api/store-workspace` without session | 401 |

The acceptance API uses the `/studio` base path. Probing the same routes without `/studio` returned 404. The protected 401 responses confirm the route exists and requires authentication; they do not prove the authenticated data flow.

## Confirmed acceptance API route families

Routes found in the deployed worker source include:
- Auth: `/api/auth/register`, `/api/auth/login`, `/api/auth/logout`, `/api/me`, MFA and session controls.
- Requests: `/api/requests`, `/api/admin/requests`, `/api/services/requests`.
- Stores: `/api/workspace-stores`, `/api/workspace-store-options`, `/api/store-drafts`, `/api/store-workspace`, `/api/stores/*`.
- Projects: `/api/project-workspaces`, `/api/projects`, `/api/project-catalog`.
- Formation: `/api/formation-documents`, `/api/formation-selections`.
- Services/admin: `/api/services/catalog`, `/api/services/admin/workspaces`, `/api/services/team`.
- Settings: `/api/settings/*`.

These route families are prefixed by `/studio` at the deployed application origin.

## Security and feature gates observed

The acceptance worker has feature flags set to:
- Registration: enabled.
- Workspace stores, store links, and projects: enabled.
- Email login, Google login, password recovery: disabled.
- Formation details and upload: disabled.

Do not present disabled capabilities as ready. Do not use any real customer credentials in acceptance tests.

## Integration plan

1. Treat the acceptance-preview worker as the Studio API gateway for this preview, since it already owns the `/studio` routes and cookie/CSRF session model.
2. Keep the separate auth-staging worker isolated; do not bridge its Bearer/session model into Studio without a deliberate shared-session design.
3. Implement a dedicated same-origin Studio client using `/studio/api`, `credentials: 'same-origin'`, HttpOnly session cookies, and CSRF from `/studio/api/me` for mutations.
4. Add contract tests for login, logout, /me, requests, stores, tenant/store ownership, CSRF rejection, and cross-origin behavior before wiring AppContext.
5. Connect read-only endpoints first; keep mock fallback explicitly marked as sample data until authenticated integration tests pass.

## Not verified / not authorized

- No authenticated test account was created or used.
- No POST/PUT/PATCH/DELETE requests were sent.
- CORS and preflight behavior were not verified.
- No tenant-isolation or cross-store access tests were run.
- No live customer data, payment processing, Shopify, production Worker, DNS, or production database was changed.
- No production deployment was performed.
