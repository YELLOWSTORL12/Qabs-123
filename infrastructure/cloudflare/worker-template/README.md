# Cloudflare Worker Template — Preview Only

This directory contains an initial preview-only authentication Worker and a sanitized configuration example. It is present in Git and is **not deployed or bound to a live D1 database** by this PR.

## Implemented routes

- `POST /studio/api/auth/register` — validates registration, applies rate limiting, writes the user, customer role and audit event to D1, then creates a session.
- `POST /studio/api/auth/login` — verifies the password hash and creates a session.
- `GET /studio/api/me` — returns the authenticated profile and CSRF token.
- `POST /studio/api/auth/logout` — checks Origin and CSRF before revoking the session.
- `GET /health` — reports `productionReady: false`.
- Password forgot/reset routes deliberately return 503 until a verified email-delivery workflow exists.

## Preview setup

1. Copy `wrangler.toml.example` into an independently maintained Worker package.
2. Replace the sample D1 database UUID with the isolated preview database ID.
3. Keep production account IDs, routes, domains and secrets out of this example.
4. Apply reviewed migrations to preview only.
5. Add secrets with `wrangler secret put` in the preview environment; never commit secret values.
6. Set `APP_ORIGIN` to the exact preview origin and use a separate preview D1 database.
7. Run the repository tests and inspect the Worker source before connecting the preview frontend.
8. Do not bind this Worker to production hostnames or production databases.

## Security and release limitations

- Registration currently creates an active account without email verification. Do not open public registration until verification is implemented.
- Password recovery is not implemented.
- The current Worker only exposes the authentication routes listed above; it is not the full workspace, stores, billing or admin API.
- The migration has not been applied to a real D1 database as part of this PR.
- CI success does not prove D1 connectivity, deployment, email delivery or production readiness.
- No route, custom domain, production environment or live payment binding is configured in this example.
