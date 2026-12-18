# QABS — Vendor & Store Foundation Integration ADR
Date: 2026-12-10  
Status: **Draft for review — no runtime or data changes**

## Decision summary

Do not copy Mercur's Seller module wholesale and do not create a second competing store model. Adopt selected domain behavior only after reconciling the existing QABS store, workspace-project, tenant, and membership models.

The target boundary for this integration is:

- **QABS user/account**: the authenticated person.
- **QABS tenant/workspace**: the customer's account-level workspace and its team.
- **QABS store**: one independently managed storefront, owned by a tenant/user and accessible through store-scoped memberships.
- **Store membership**: the relationship between a user and one store, with a role scoped to that store.
- **Store lifecycle**: server-authoritative review and operational state; never inferred from frontend visibility or project status.

A workspace project of type `store` is currently a builder/workspace record, not proof of a published operational storefront.

## Evidence from QABS main

Reviewed at `main` SHA `63477dbbc21d12333536955c3b3e42b2b8fd0201`.

1. `src/context/AppContext.tsx` contains local-preview store actions and local storage persistence. Its own comment states that the client-side tenant guard is for the local demo and production requires server-side authorization.
2. `infrastructure/cloudflare/workers/qabs-digital-portal-staging/workspace-stores.mjs` lists store-type workspace projects and saves setup preferences. Its response explicitly reports `publication_state: 'not_implemented'`, `published: false`, and `operational_commerce_migrated: false`.
3. `infrastructure/cloudflare/workers/qabs-digital-portal-staging/team.mjs` implements workspace memberships and invitations with workspace roles `owner/admin/editor/viewer`. It does not establish a store-specific team or Mercur-style store roles.
4. `migrations/0001_qabs_core.sql` already defines `stores` and `store_members` with a store owner and store-scoped membership role. However, the reviewed workspace-store Worker uses `projects`, `project_workspaces`, and `project_memberships`; the migration tables must not be assumed to be the active backing model for that Worker.
5. `infrastructure/cloudflare/worker-template/src/rolePolicy.mjs` allows the session role catalogue and identifies `owner/admin` as privileged store reviewers. The exact role and resource boundary must be enforced in the relevant Worker route, not in React.
6. The separate isolated commerce Worker under `infrastructure/cloudflare/workers/qabs-isolated-staging-worker-staging/` uses its own `staging_tenants` / `staging_stores` model and tenant-scoped commerce tables. It is not automatically interchangeable with the workspace-store Worker or the core migration schema.

## Mercur behavior worth adopting

Source reviewed: `mercurjs/mercur`, default branch `main`; repository LICENSE is MIT (copyright and license notice must be retained for any copied substantial portions).

Relevant behavior documented or implemented in Mercur:

- Seller profile has a distinct lifecycle, status reason, approval/rejection timestamps, and optional scheduled closure.
- Lifecycle transitions are explicit workflows: pending approval → open; pending/open → suspended; suspended → open; pending/suspended → terminated; terminated → suspended. Invalid transitions fail without changing state.
- A person and their membership are separate records. A member can belong to multiple stores with a different role in each.
- Membership is unique per store/person; one owner membership is protected from role change/removal.
- Invitations are store-scoped, time-limited, single-use, and reuse an existing person account where appropriate.
- Store-specific authorization checks membership in the active store and scopes reads/writes to that store.
- The platform operator controls premium status; it is not self-assigned by a store member.

Useful source references:
- `packages/core/src/modules/seller/models/seller.ts`
- `packages/core/src/modules/seller/models/seller-member.ts`
- `packages/core/src/workflows/seller/workflows/approve-seller.ts`
- `apps/docs/platform/store/concepts/lifecycle.mdx`
- `apps/docs/platform/store/concepts/team.mdx`
- `LICENSE`

## Required QABS domain mapping before implementation

| Mercur concept | QABS target | Required decision |
| --- | --- | --- |
| Seller | Canonical QABS store record | Confirm `stores` is the canonical operational store table; do not treat workspace projects as published stores |
| Member | Existing authenticated user | Reuse the same user identity; no duplicate member identity table without a proven need |
| SellerMember | `store_members` | Confirm active schema, unique (store_id,user_id), owner protection, and store-scoped role checks |
| SellerRole | QABS store permission set | Define explicit capabilities for owner, store admin, catalog, orders, accounting, and support; do not map workspace editor/viewer blindly |
| MemberInvite | Store-scoped invitation | Add only after email verification and delivery provider are ready; store only a token hash, enforce expiry and one-time use |
| Seller lifecycle | Server-side store lifecycle | Define allowed transitions and audit events; keep builder draft/configuration separate from operational publication |
| Scheduled closure | Store availability overlay | Do not overload lifecycle status; add only when checkout/order paths enforce it |
| Premium | Operator-controlled store flag | Defer until QABS has an approved commercial meaning and UI disclosure |

## Implementation sequence

### Batch 1 — schema and authorization contract (no production migration)

- Confirm the active D1 database and schema for the isolated Worker that will own canonical store operations.
- Reconcile `stores/store_members` in the core migration with the current project/workspace tables and the isolated commerce staging schema.
- Publish one canonical store API contract: list, create draft, retrieve, update profile, submit for review, review decision, suspend, reinstate, and store-member operations.
- Derive actor identity, tenant, and store membership from the authenticated server session. Never accept owner or tenant IDs as authority from request JSON.
- Make every store query and mutation constrain both store ID and tenant/owner scope.
- Add an audit event for every lifecycle, ownership, membership, and permission change.

### Batch 2 — lifecycle and team

- Implement explicit transition validation with optimistic revision checks.
- Protect the owner membership from removal or demotion; require a deliberate ownership-transfer workflow if ever supported.
- Add invitations only when verified-email and real delivery gates are satisfied. Until then, keep invite delivery disabled and do not expose fake success.
- Keep suspended/terminated records and their history; do not delete customer/store data as a lifecycle shortcut.

### Batch 3 — UI adapter and acceptance tests

- Replace local-only store lifecycle actions with a typed API adapter only after the backend contract is verified.
- Keep mock data clearly labeled and isolated to UI tests.
- Test cross-tenant access, cross-store access, role escalation, owner removal, expired/replayed invites, invalid transitions, revision conflicts, and suspended-store restrictions.
- Keep payment activation, payout details, external email, Shopify mutations, DNS, and production bindings disabled in this batch.

## Acceptance gates

- [ ] One canonical operational store model selected and documented.
- [ ] D1 schema/bindings verified in isolated preview; no production DB assumed.
- [ ] Server-side RBAC and tenant/store scoping proven with negative tests.
- [ ] Lifecycle transition matrix and audit trail tested.
- [ ] Owner protection and store-specific membership tests pass.
- [ ] Email invite flow remains disabled until verified-email and provider checks pass.
- [ ] No payment, payout, DNS, Shopify, customer-data migration, or production deployment changes.
- [ ] CI, lint, unit tests, and build pass on the proposed branch.
- [ ] Independent review before merge.

## Explicit non-goals

This ADR does not copy Mercur's Medusa/PostgreSQL runtime, does not import its database migrations, does not create or alter any D1 database, does not change Cloudflare bindings, and does not claim that a vendor/store backend is production-ready.
