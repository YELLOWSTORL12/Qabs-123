# Cloudflare Worker Template — Preview Only

This directory contains an initial authentication Worker template. The repository-root `wrangler.jsonc` deploys the React static-assets preview separately. The authentication API runs as the isolated Worker `qabs-179-auth-preview`.

An isolated D1 database named `qabs-179-preview-20261130` (ID `a8cdb6bd-f39b-467f-9e09-0ee46a0a56d7`) was created on 2026-11-30 in APAC. Migrations `0001_qabs_core.sql` and `0002_auth_action_tokens.sql` were applied successfully and the expected tables/roles were verified. A read-only Cloudflare settings check on 2026-12-01 confirms the Worker has a `DB` binding pointing to this exact isolated database. The database was verified empty at the last recorded D1 inspection; no customer or owner account was created.

## Implemented routes in source

- `POST /studio/api/auth/register` — creates a pending customer account and sends a verification link only when `RESEND_API_KEY` and `MAIL_FROM` are configured; otherwise fails closed with 503 before D1 writes.
- `POST /studio/api/auth/verify-email` — consumes a 32-byte random, SHA-256-hashed, single-use token and activates the pending account; token expires after 30 minutes.
- `POST /studio/api/auth/login` — verifies the password hash and creates a session.
- `GET /studio/api/me` — returns the authenticated profile and CSRF token.
- `POST /studio/api/auth/logout` — checks Origin and CSRF before revoking the session.
- `GET /health` — reports `productionReady: false`.
- `GET /studio/api/store-drafts` — lists only stores owned by the authenticated user.
- `POST /studio/api/store-drafts` — creates an owner-scoped draft after Origin and CSRF checks.
- `PATCH /studio/api/store-drafts/:id` — edits only an owned draft or changes-requested store.
- `POST /studio/api/store-drafts/:id/submit` — submits only an owned draft or changes-requested store.
- `POST /studio/api/auth/password/forgot` — returns a generic response for unknown accounts and sends a single-use reset link for verified accounts when Resend is configured.
- `POST /studio/api/auth/password/reset` — validates and consumes a single-use token, changes the password, and revokes existing sessions. Reset tokens expire after 30 minutes.

## Preview database

- Database: `qabs-179-preview-20261130` (isolated, APAC).
- Applied schema: core users/sessions/roles/stores/requests/invoices/audit/rate-limit tables and one-time auth action token table.
- Verified seeded roles: owner, admin, staff, customer, partner, store_owner, store_staff.
- Verified zero rows in users, sessions, stores, service_requests, invoices and auth_action_tokens.
- No real customer data, email credentials, payment secrets or production bindings.

## Store draft API implementation

The Worker source includes an owner-scoped draft lifecycle (list, create, edit, submit) and an owner/admin review queue and review mutation. All mutations require an allowed Origin, an authenticated session and the session CSRF token. SQL updates include `owner_user_id` and allowed status predicates.

The current `POST /studio/api/store-drafts` contract accepts `{ "name": "Store name" }` and returns `{ "store": { "id", "name", "slug", "status", "created_at", "updated_at" } }`. The Worker generates the slug server-side. It does not currently accept template metadata or an idempotency key; the client must not claim that either is persisted or enforced. Admin review uses `GET /studio/api/admin/store-reviews` and `POST /studio/api/admin/store-drafts/:id/review`; supported transitions include approve, mark_published (workflow state only), request_changes, reject and suspend. These routes remain source-only until the Worker is safely deployed and integrated with the isolated D1 database.

## Remaining before Worker integration

1. Add live D1 integration tests for login/session/CSRF/rate limiting, token lifecycle, and tenant isolation against this isolated database.
1. Configure `RESEND_API_KEY` as a Worker secret and `MAIL_FROM` as a non-secret sender setting on the isolated preview Worker only, after the owner authorizes the sender/domain. No provider secret is currently bound and no email has been sent.
2. Add D1 integration tests for token creation, expiration, single-use, password update and session revocation; current CI tests cover fail-closed behavior but do not yet exercise successful delivery or D1 token transactions.
3. Keep signup and recovery UI disabled until the provider is configured and a controlled delivery test is approved and passes.
4. Confirm the verification/reset links use the deployed preview origin and complete browser acceptance before enabling customer-facing controls.

## Security and release limitations

- Public registration and password recovery backend flows are implemented in source but fail closed with 503 while Resend configuration is absent.
- Signup and recovery UI remain intentionally disabled pending an approved sender/domain, secret binding, and successful end-to-end email tests.
- No actual email has been sent from this implementation.
- This Worker is not the full workspace, stores, billing or admin API.
- The isolated D1 database is provisioned, migrated, and its exact ID is confirmed in the Worker `DB` binding. This configuration check does not itself prove that every API query succeeds against D1.
- CI success does not prove D1 connectivity, deployment, email delivery or production readiness.
- No email provider secret, custom production domain, production route, production database, payment integration or live secret is configured.
- Do not bind this Worker to production hostnames or production databases.
