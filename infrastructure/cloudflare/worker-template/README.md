# Cloudflare Worker Template — Preview Only

This directory contains an initial authentication Worker template. The repository-root `wrangler.jsonc` deploys the React static-assets preview separately; it does not expose this Worker or bind D1.

An isolated D1 database named `qabs-179-preview-20261130` was created on 2026-11-30 in APAC. Migrations `0001_qabs_core.sql` and `0002_auth_action_tokens.sql` were applied successfully and the expected tables/roles were verified. The database is empty and is **not yet bound to this Worker**.

## Implemented routes in source

- `POST /studio/api/auth/register` — intentionally blocked with 503 until email verification is implemented; it does not touch D1.
- `POST /studio/api/auth/login` — verifies the password hash and creates a session.
- `GET /studio/api/me` — returns the authenticated profile and CSRF token.
- `POST /studio/api/auth/logout` — checks Origin and CSRF before revoking the session.
- `GET /health` — reports `productionReady: false`.
- Password forgot/reset routes deliberately return 503 until a verified email-delivery workflow exists.

## Preview database

- Database: `qabs-179-preview-20261130` (isolated, APAC).
- Applied schema: core users/sessions/roles/stores/requests/invoices/audit/rate-limit tables and one-time auth action token table.
- Verified seeded roles: owner, admin, staff, customer, partner, store_owner, store_staff.
- Verified zero rows in users, sessions, stores, service_requests, invoices and auth_action_tokens.
- No real customer data, email credentials, payment secrets or production bindings.

## Remaining before Worker integration

1. Bind this Worker to the isolated D1 database only.
2. Add D1 integration tests for login/session/CSRF/rate limiting and tenant isolation.
3. Implement email verification and password recovery with one-time hashed tokens.
4. Configure an email provider only in isolated preview after separate approval; no email has been sent.
5. Connect the frontend after the API contract and security tests pass.

## Security and release limitations

- Public registration remains intentionally disabled with 503.
- Password recovery is not implemented.
- This Worker is not the full workspace, stores, billing or admin API.
- The isolated D1 database is provisioned and migrated, but not bound to the Worker.
- CI success does not prove D1 connectivity, deployment, email delivery or production readiness.
- No custom domain, production route, production database, payment integration or live secret is configured.
- Do not bind this Worker to production hostnames or production databases.
