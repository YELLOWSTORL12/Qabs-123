# QABS Worker API — isolated foundation

This Worker exposes:
- `GET /healthz` and `GET /api/v1/health`
- `POST /api/v1/auth/signup`
- `POST /api/v1/auth/login`
- `GET /api/v1/auth/me`
- `POST /api/v1/auth/logout`
- `POST /api/v1/auth/verify-email` (consumes a one-time verification token)
- `POST /api/v1/auth/password/reset` (consumes a one-time reset token and revokes all sessions)

## Authentication status
- Passwords use PBKDF2-HMAC-SHA-256 with per-user random salts.
- Session tokens are random, stored only as SHA-256 hashes, and delivered in Secure, HttpOnly, SameSite=Lax cookies.
- Login requires an active user with a non-null `email_verified_at`.
- Signup creates a pending user and tenant. **Email verification delivery is not configured yet**, so newly registered users cannot sign in until the verification workflow is implemented.
- Login and signup have D1-backed per-email/IP rate-limit buckets.
- Email verification and password-reset token consumers store only SHA-256 token digests, enforce expiry and one-time consumption, and password reset revokes all existing sessions.
- Global platform roles are stored separately from tenant/store roles; permission checks require an explicit active assignment. Signup never grants a platform role.
- Resend delivery adapter is implemented but only activates when `RESEND_API_KEY`, `AUTH_MAIL_FROM`, and `APP_ORIGIN` are configured on the Worker. No secret was configured by this PR and no email was sent during development.
- Signup/resend and forgot-password routes issue one-time tokens and send email when configured; email-request routes return generic responses to reduce account enumeration.
- React pages `/verify-email` and `/reset-password`, a typed Worker auth client, and recovery/resend forms are now implemented behind `VITE_QABS_WORKER_AUTH_ENABLED` (default false). The login/register/session integration is opt-in and must remain disabled until the Worker is deployed behind a same-origin `/api/v1` proxy with isolated D1 and verified mail configuration.
- State-changing auth routes require an exact same-origin `Origin` header. Set `APP_ORIGIN` to the browser-facing portal origin when the Worker is behind a proxy.

## Required D1 binding
Bind only a dedicated isolated Staging database as `DB`. Apply migrations 0001–0006 to a disposable/local database for testing first. The migrations in this PR have **not** been applied to any remote D1 database. Configure `VITE_QABS_WORKER_AUTH_ENABLED=true` only after the proxy and isolated D1 are ready. Configure `RESEND_API_KEY`, `AUTH_MAIL_FROM`, and `APP_ORIGIN` as isolated Staging settings only after sender-domain verification; never copy secrets from another Worker.

## Safety boundary
- No R2, KV, Shopify, payment provider, email delivery, or production data access is implemented.
- No business routes are enabled.
- Do not deploy until the Staging resource map, D1 identity, secret/configuration review, and a separate deployment authorization are complete.

## Local checks
`node --experimental-strip-types --test apps/worker-api/tests/*.test.mjs`
