# Cloudflare Worker Template — Preview Only

This directory contains an initial authentication Worker template. The repository-root `wrangler.jsonc` deploys the React static-assets preview separately; it does not expose this Worker or bind D1.

An isolated D1 database named `qabs-179-preview-20261130` was created on 2026-11-30 in APAC. Migrations `0001_qabs_core.sql` and `0002_auth_action_tokens.sql` were applied successfully and the expected tables/roles were verified. The database is empty and is **not yet bound to this Worker**.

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
