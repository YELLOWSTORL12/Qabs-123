# Studio API client boundary

The standalone same-origin client uses HttpOnly cookie sessions (credentials: same-origin) and obtains a CSRF token from GET /studio/api/me before mutations. It never reads, persists, or sends a bearer/session token from browser storage.

The client is deliberately not connected to AppContext. The current UI remains local-demo state until authenticated end-to-end and tenant/store-ownership checks pass against an isolated test tenant. Server-side authorization remains mandatory.

The client covers config/me/login/register/logout, read-only request and store lists, and guarded request/draft mutations. It does not implement payments, checkout, Shopify, or production deployment. See QABS_API_CONTRACT_MAP.md for observed contract and feature gates.

## Live read-only preview probe — 2026-11-20

The deployed acceptance-preview origin was probed with GET only:
- /studio/api/config returned HTTP 200.
- /studio/api/me returned HTTP 401 with authentication_required.
- /studio/api/workspace-stores returned HTTP 401 with authentication_required.

The current live config reports registration=false, emailVerification=false,
passwordRecovery=false, emailCodeLogin=false, googleSignIn=false, and
formationDetails=false. This live response supersedes older historical notes
that described registration as enabled. Do not expose registration or
formation-detail workflows as available until the deployed config changes and
is re-verified.

The Worker source confirms GET /studio/api/me returns the CSRF value as
the JSON property csrf. The client accepts that property. Login and
registration are pre-session routes and therefore do not perform a CSRF
bootstrap; authenticated mutations, including logout, obtain the CSRF token
from /me first. These observations do not establish successful authenticated
login, registration, ownership isolation, or mutation behavior.

## Origin boundary

The public `preview.qabs1.store` host is not an authenticated Studio origin.
The deployed Studio session cookie is `SameSite=Strict` and belongs to the
portal origin. A successful unauthenticated `/config` response from the
static preview does not mean browser requests from that origin can carry the
portal session. The client now refuses browser execution on hosts other than
`portal.qabs1.store` (plus local development hosts), clears stale CSRF state
after 401, and clears CSRF state after login/register/logout transitions.
Do not connect this client to the static Pages preview. First verify the
portal same-origin route and cookie boundary, then run authenticated
two-account/two-store ownership tests on isolated acceptance data.

## Portal route reconciliation — 2026-11-20

The live portal-origin Worker source was inspected separately from the
acceptance-preview Worker. It exposes `GET /api/requests`,
`POST /api/requests`, `GET /api/admin/requests`, and
`GET/POST /api/store-drafts` (with owner scoping in the SQL queries).
The portal Worker conditionally dispatches `/api/workspace-stores` and
`/api/workspace-store-options` through `workspaceStoresRoute` when
`WORKSPACE_STORES_ENABLED=true`. The handler requires an authenticated user
and a valid `workspace_id`, checks active workspace membership, and returns
owner/member-scoped project stores with pagination and counts. The client
therefore exposes `projectWorkspaces`, `listStoreOptions`, and a required-
workspace-ID `workspaceStores` method, while retaining the separate
`listStoreDrafts` endpoint for unlinked editor drafts. The live unauthenticated
401 does not prove that the feature flag is enabled or that an authenticated
workspace request succeeds; verify those with an authorized test account.

The portal config currently reports registration, email verification,
password recovery, email-code login and Google sign-in enabled. This is a
configuration observation only; no account was created, no login attempted,
and no email sent. `/studio/api/me` correctly returns 401 without a session.
The registration path must remain subject to server feature flags and
email-verification flow. This still does not prove authenticated tenant or
store ownership behavior.
