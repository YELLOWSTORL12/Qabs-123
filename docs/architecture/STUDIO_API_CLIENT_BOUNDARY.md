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
