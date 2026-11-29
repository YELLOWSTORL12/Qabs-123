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

## Historical origin boundary — 2026-11-20 (superseded for dedicated Preview)

The 2026-11-20 warning below applied to the earlier acceptance-preview deployment, whose Studio session cookie belonged to the portal origin. It remains a valid warning for that old architecture, but it is superseded for the dedicated Pages Preview deployment documented below. The dedicated Preview uses its own isolated Worker with `APP_ORIGIN=https://preview.qabs1.store`; it does not reuse the portal-origin session cookie or production database.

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


## Dedicated Pages Preview — 2026-11-23

The current static application is deployed through the dedicated Cloudflare Pages project `qabs-portal-preview`, with custom domain `preview.qabs1.store`. Its Pages production branch is `preview/qabs-auth-gate-20261123`; “production” here is only the deployment environment name inside this Preview-only Pages project. It is not the `qabs1.store` Shopify store or the `portal.qabs1.store` production Worker.

The Preview Pages Functions:
- `/studio/api/*` forwards the original same-origin request to the isolated `STUDIO_API` service binding.
- `/health` probes `/studio/api/config` without forwarding a user cookie and returns 200 only when the API identifies itself as `isolated-preview` and explicitly reports `payments=false`. It fails closed if the binding points at a production-limited API or a payment-enabled configuration.

The Pages service binding is `STUDIO_API → qabs-recovered-dashboard-staging-20261110`. That Worker is configured with `APP_ORIGIN=https://preview.qabs1.store`, `APP_BASEPATH=/studio`, its own staging D1 database, and its own R2 bucket. The Pages project has no binding to the production portal Worker or production database. The Worker source enforces the configured Origin for state-changing requests and validates the session-bound `X-CSRF-Token` on non-GET/HEAD requests. The browser client uses same-origin cookies, obtains the CSRF value from `GET /studio/api/me`, and rejects hosts outside the explicit QABS allowlist.

The Preview auth-gate change was validated by GitHub Actions run [45124046835](https://github.com/YELLOWSTORL12/Qabs-123/actions/runs/45124046835) for commit `e0fbe6c6139b543a4c7964f7807e23df40a09228`; lint, automated tests, build, and the source secret-pattern check passed. Cloudflare Pages deployment `a09ec92b-0bd8-4e91-a6d2-2236c6e7fa60` completed its build and deploy stages successfully and attached the `preview.qabs1.store` alias.

The React business workspace is still local demo state. Stores, products, orders, customers, billing, commissions, and other business records must not be represented as live server data until authenticated two-account/two-store ownership tests pass and the UI is connected to the corresponding server endpoints. The current Pages deployment does not activate payments, Shopify checkout, or real transactions.

Email-dependent capabilities remain unavailable until a mail provider is configured and verified on the isolated staging Worker. No real email was sent. Account registration and password-based login still require controlled end-to-end testing; password recovery, email-code login, and email verification must not be advertised as ready unless the deployed capability endpoint confirms them.

Verification status for this deployment: GitHub CI **PASS**; Pages build/deploy stages **PASS**; Preview domain alias **PASS**; live public HTTP smoke checks for `/`, `/health`, `/studio/api/config`, and unauthenticated `/studio/api/me` **NOT VERIFIED** in this run. A successful Pages deployment alone is not proof that authenticated tenant/store flows are complete.

The Preview branch now also runs the read-only live smoke script on each push to `preview/**` after the normal lint, test, and build steps. The smoke script retries transient deployment windows for up to eight attempts and checks only safe unauthenticated GET paths; it does not establish authenticated account or tenant isolation.

The Preview health probe now checks the upstream environment marker and payment flag, not just the HTTP status and JSON content type. This makes an accidental production service binding or payment-enabled config report degraded health instead of passing.

The live smoke script also parses the JSON bodies from `/health` and `/studio/api/config`: it requires `status=ok`, `environment=preview`, `api=ok`, `stage=isolated-preview`, and `payments=false`. A production-limited or payment-enabled API cannot pass solely by returning HTTP 200.
