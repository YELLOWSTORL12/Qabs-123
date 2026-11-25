# Phase 2 — D1, sessions and explicit service-review permissions

## Scope and safety
- Work is isolated to `feat/phase2-services-integrations-isolated-20261124`.
- No merge to `main`; no deployment to the existing Staging or production Workers.
- No R2 or email integration in this step.
- No store, product, order, theme, shipping, domain, checkout, payment, CSS, layout, or copy changes.
- The new D1 database contains schema only; no existing customer records were copied.

## Changes
1. Added `migrations/0001_services_phase2.sql` for the service workflow and identity tables needed by the current Worker contract: users, sessions, MFA/session assurance, rate limits, workspaces, memberships, service requests, request events, messages, files metadata, and team grants.
2. Added `qs_team_permissions` with workspace-scoped `service_requests:review` and `service_requests:read_all` grants, plus `qs_team_permission_events` for grant/revoke audit history.
3. Added `service-permissions.mjs`; permission lookup fails closed and checks a specific workspace/user/permission tuple.
4. Updated `services-api.mjs`: team membership continues to permit the existing scoped read queue, but quote/status/delivery review operations and the execution list require the explicit `service_requests:review` grant. The response's `can_execute` now reflects that grant rather than membership.
5. Added the admin-only `POST /api/services/team/permissions` route. It requires a pre-existing team membership and records permission grant/revoke events. Removing team membership also removes its permissions and writes revocation events.
6. Updated the Worker reauthentication gate so both team membership and permission-administration writes require reauthentication.
7. Added `wrangler.phase2-preview.toml`, a separate Workers.dev profile bound to `qabs-services-phase2-test-20261124`; it does not point to the existing Staging or production Worker.

## Environment actions and verification
- Created D1 database: `qabs-services-phase2-test-20261124` (`e1e71a81-32d6-43fb-9259-9fcaceeeda5f`).
- Applied 22 D1 schema statements successfully; a read-only `sqlite_master` query confirmed the expected service/auth tables and indexes are present.
- No customer data was migrated.
- JavaScript parse checks: `services-api.mjs` PASS; `worker.mjs` PASS after removing module imports for parser validation.
- Permission unit tests: 3/3 PASS (membership-only denied; explicit grant scoped to workspace; unknown permission fails closed).
- D1 synthetic write/read test was attempted through the account API but blocked by the platform safety gate; therefore draft/decision/event persistence and session-cookie handling have NOT been verified through a running Worker.
- The isolated Worker profile has been prepared but has NOT been deployed. No runtime endpoint, HTTP E2E, or actual session-cookie flow has been tested.

## Not complete / blockers
This is an implementation checkpoint, not a completed end-to-end integration. The source API uses the existing `env.DB` and `user()` session resolver, and the isolated profile binds `DB` to the new D1 database. However, a running isolated Worker is still required to verify the binding and the real authentication/session flow. The current tool path did not permit the synthetic D1 data writes needed to validate persistence and authorization end-to-end.

R2 and email remain deliberately unbound and untouched. The existing product-card component has also not been changed in this checkpoint; that UI adaptation is separate and must reuse the current component without altering styles or commerce behavior.

## Tests
- `node --test tests/service-permissions.test.mjs`: 3 passed, 0 failed (run against the same helper implementation in a local Node harness).
- Static module parse checks: `services-api.mjs` PASS, `worker.mjs` PASS.
- D1 schema read-back: 15 expected non-system tables confirmed (plus Cloudflare's internal `_cf_KV`).
- Full API E2E: NOT RUN.
