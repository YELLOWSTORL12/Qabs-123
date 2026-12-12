# QABS Identity Bridge — Staging Plan

## Status
Architecture plan only. This branch does not change authentication behavior, database data, Worker bindings, secrets, or deployment configuration.

## Current system boundary
- Cloudflare Workers + D1 remain the operational source of truth for commerce users, stores, sessions, and store-scoped data.
- The existing Workspace/Studio session remains the authentication authority for the current application.
- Supabase is not introduced as a second browser-side login system.

## Identity mapping
Use the existing server-managed explicit identity-link record as the authoritative mapping:
- Workspace identity: `studio_user_id`
- Commerce identity: `commerce_user_id`
- Supabase identity (future optional profile association): `supabase_user_id`

Never link accounts by matching email addresses. A mapping must be created only after the user proves control of both existing accounts and explicitly confirms the link. Enforce one-to-one uniqueness in the database.

## Recommended integration sequence
1. Keep current Cloudflare authentication and session cookies unchanged.
2. Add a server-only Supabase adapter in the Worker, initialized from server-side environment bindings. Never expose a secret key to Vite or browser code.
3. Decide whether Supabase Auth is actually required. If the goal is profile storage only, prefer a service-side profile association without creating a parallel login flow.
4. If Supabase Auth is required, create the Supabase identity only after verified account linking; persist the mapping transactionally/idempotently and define recovery for partial failures.
5. Restrict profile reads/writes to server-authorized requests. Do not let a client-supplied user ID select another user's profile.
6. Keep D1 as the source of truth for store ownership, roles, subscriptions, orders, and sessions unless a separately reviewed migration changes that boundary.

## Staging acceptance tests
- Existing D1 users can sign in exactly as before.
- Unlinked users cannot obtain a linked commerce session.
- Linking requires fresh proof of both accounts and explicit confirmation.
- Email equality alone never links identities.
- A Workspace identity and a commerce identity cannot be linked to multiple counterparts.
- Changing commerce credentials invalidates/requires relinking according to the existing fingerprint policy.
- Cross-store reads/writes remain denied.
- Missing/invalid Supabase configuration fails closed for Supabase-dependent operations without breaking the existing Cloudflare login path.
- No production resources, DNS, email, payments, Shopify, or existing user records are modified.

## Rollback
Disable the new Supabase-dependent route/feature flag and leave existing Cloudflare/D1 authentication untouched. Do not delete identity mappings or user data as part of rollback.

## Explicit non-goals for this phase
- No migration of the existing 13 staging users.
- No automatic account creation or email-based matching.
- No production deployment.
- No changes to existing secrets or bindings.
- No Supabase Auth dual-login rollout.
