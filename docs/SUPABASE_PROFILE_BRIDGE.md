# Supabase profile bridge (staging-first)

## Scope
This module is a server-only, read-only adapter for fetching a QABS profile after an explicit identity mapping already exists in public.qabs_identity_links. It does not create Supabase Auth users, profiles, or identity links; it does not change Cloudflare sessions or D1 records.

## Required Worker bindings
- SUPABASE_URL: project URL (HTTPS).
- SUPABASE_SECRET_KEY: server-only Supabase secret key. Never expose it through Vite, client-side configuration, HTML, or browser responses.

## Call contract
Call getLinkedSupabaseProfile(env, authenticatedLegacyUserId) only after the existing Cloudflare Worker has authenticated the request and derived the legacy user ID from its verified session. Never accept that ID from a client-supplied body, header, or query parameter.

The adapter:
1. Looks up exactly one row in public.qabs_identity_links by legacy_user_id.
2. Returns null if no explicit mapping exists.
3. Fetches the matching public.qabs_profiles row only after the mapping is validated.
4. Fails closed for duplicate/malformed mappings and upstream failures.

## Deliberate non-goals
- No email-based matching.
- No automatic account linking or Auth user creation.
- No profile writes or migration of existing users.
- No change to login, logout, cookies, CSRF, D1, production Workers, or DNS.

## Next integration gate
Before adding an HTTP route, confirm the canonical legacy identifier for the existing commerce/workspace identity pair and define which authenticated endpoint may expose the profile fields. Then add route-level tests for authentication, CSRF, origin, ownership, and tenant isolation. The current module is intentionally not wired into the request router.
