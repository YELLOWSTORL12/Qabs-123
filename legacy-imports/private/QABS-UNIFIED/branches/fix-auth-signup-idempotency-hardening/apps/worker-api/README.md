# QABS Worker API — isolated foundation

The isolated Staging Worker is configured with `src/auth-entry.ts`. It allowlists authentication, health, and tenant-scoped `/api/v1/requests` paths only. The preview router must forward `/api/v1/auth/*` and `/api/v1/requests` through its separate `AUTH` service binding before this API is browser-accessible; all existing legacy routes remain on the legacy `API` binding.

## Exposed routes
- `GET /healthz` and `GET /api/v1/health`
- `POST /api/v1/auth/signup`
- `POST /api/v1/auth/login`
- `GET /api/v1/auth/me`
- `POST /api/v1/auth/logout`
- `POST /api/v1/auth/verification/resend`
- `POST /api/v1/auth/password/forgot`
- `POST /api/v1/auth/verify-email`
- `POST /api/v1/auth/password/reset`
- `GET /api/v1/requests` (authenticated; server-derived active tenant)
- `POST /api/v1/requests` (authenticated; same-origin; requires UUID `attemptId`)

## Staging deployment
- Approved request-session integration merged in PR #112; migration 0007 applied to the isolated Staging D1 database.
- The auth Worker deployment for the versioned requests route is performed by the guarded `deploy(auth):` workflow on this Staging branch only.

## Authentication status
- Passwords use PBKDF2-HMAC-SHA-256 with per-user random salts.
- Session tokens are random, stored only as SHA-256 hashes, and delivered in Secure, HttpOnly, SameSite=Lax cookies.
- Login requires an active user with a verified email.
- Signup creates a pending user and tenant. Email delivery is not configured, so end-to-end verification and customer sign-in have not yet been proven.
- Login and signup have D1-backed per-email/IP rate-limit buckets.
- Verification and password-reset token consumers store SHA-256 token digests, enforce expiry and one-time consumption, and password reset revokes existing sessions.
- Global platform roles are stored separately from tenant/store roles; signup never grants a platform role.
- The email adapter is implemented but inactive until `RESEND_API_KEY`, `AUTH_MAIL_FROM`, and `APP_ORIGIN` are configured on this Worker after sender-domain verification. No email secret has been configured.
- React verification/reset pages and the typed Worker auth client are opt-in behind `VITE_QABS_WORKER_AUTH_ENABLED`, which remains disabled pending mail setup and end-to-end tests.
- State-changing auth routes require an exact same-origin `Origin` header.

## Isolated Staging resources
- Worker: `qabs-auth-staging-20261115`
- D1: `qabs-auth-staging-20261115` (`3c377d25-40c6-423c-8efb-6073e242547f`)
- D1 migrations `0001`–`0006` were applied to the dedicated database. Migration `0007_request_idempotency.sql` is added in the requests integration PR and must be applied to this isolated D1 before deployment.
- The existing Staging database and legacy API binding were not replaced.
- A rollback copy of the preview router was created as `qabs-preview-router-backup-20261115`.

## Deployment and verification
- The auth Worker deployment workflow is gated to an explicit `deploy(auth):` push on its dedicated branch.
- The GitHub Actions deployment job completed successfully on run `43738228336`.
- The preview router currently sends `/api/v1/auth/*` to the auth Worker; the `/api/v1/requests` forwarding change is pending after migration and CI verification.
- External HTTP smoke tests are still outstanding: the available execution environment blocks requests to the preview and workers.dev hostnames. Do not describe signup, login, email verification, or legacy route preservation as end-to-end tested until a browser/network test passes.
- Request creation is tenant-scoped and idempotent per tenant using a client-generated UUID `attemptId`; the server derives tenant membership from the authenticated HttpOnly session.
- The portal uses the versioned requests endpoint only when `VITE_QABS_WORKER_AUTH_ENABLED=true`; otherwise it retains the existing legacy staging endpoint.
- Keep `VITE_QABS_WORKER_AUTH_ENABLED` disabled until migration 0007 is applied, preview routing is updated, email delivery is configured, and end-to-end checks pass.

## Safety boundary
- No Shopify production settings, payment settings, DNS records, or production data were changed.
- No real payment collection or business routes were enabled on the auth-only Worker.
- Do not copy secrets from another Worker. Configure only dedicated Staging mail secrets after sender-domain verification.

## Local checks
`node --experimental-strip-types --test apps/worker-api/tests/*.test.mjs`
