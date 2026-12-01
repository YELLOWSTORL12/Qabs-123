# Cloudflare Worker Template — Preview Only

This directory contains an initial authentication Worker template. The repository-root `wrangler.jsonc` deploys the React static-assets preview separately. The authentication API runs as the isolated Worker `qabs-179-auth-preview`.

An isolated D1 database named `qabs-179-preview-20261130` (ID `a8cdb6bd-f39b-467f-9e09-0ee46a0a56d7`) was created on 2026-11-30 in APAC. Migrations `0001_qabs_core.sql` and `0002_auth_action_tokens.sql` were applied successfully and the expected tables/roles were verified. A read-only Cloudflare settings check on 2026-12-01 confirms the Worker has a `DB` binding pointing to this exact isolated database. The database was verified empty at the last recorded D1 inspection; no customer or owner account was created.

## Implemented routes in source

- `POST /studio/api/auth/register` — intentionally blocked with 503 until email verification is implemented; it does not touch D1.
- `POST /studio/api/auth/login` — verifies the password hash and creates a session.
- `GET /studio/api/me` — returns the authenticated profile and CSRF token.
- `POST /studio/api/auth/logout` — checks Origin and CSRF before revoking the session.
- `GET /health` — reports `productionReady: false`.
- `GET /studio/api/store-drafts` — lists only stores owned by the authenticated user.
- `POST /studio/api/store-drafts` — creates an owner-scoped draft after Origin and CSRF checks.
- `PATCH /studio/api/store-drafts/:id` — edits only an owned draft or changes-requested store.
- `POST /studio/api/store-drafts/:id/submit` — submits only an owned draft or changes-requested store.
- Password forgot/reset routes deliberately return 503 until a verified email-delivery workflow exists.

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
2. Implement email verification and password recovery with one-time hashed tokens using the existing `auth_action_tokens` table.
3. Configure the selected email provider only in isolated preview after explicit approval; no email has been sent and no provider secret is currently bound.
4. Keep signup and recovery UI disabled until delivery and token lifecycle are verified end to end.
5. Connect the frontend after the API contract and security tests pass.

## Security and release limitations

- Public registration remains intentionally disabled with 503.
- Password recovery is not implemented.
- This Worker is not the full workspace, stores, billing or admin API.
- The isolated D1 database is provisioned, migrated, and its exact ID is confirmed in the Worker `DB` binding. This configuration check does not itself prove that every API query succeeds against D1.
- CI success does not prove D1 connectivity, deployment, email delivery or production readiness.
- No custom domain, production route, production database, payment integration or live secret is configured.
- Do not bind this Worker to production hostnames or production databases.
