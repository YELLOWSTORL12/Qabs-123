# QABS Supabase Auth integration — staged plan

Status: foundation provisioned and verified in Supabase project `vgdavgznubdvrklsxbkk`. Frontend login has NOT been switched and no deployment has occurred.

## Current verified application architecture

- The canonical React/Vite application uses `src/context/AppContext.tsx`.
- Its login, registration, recovery, and logout currently call `src/services/studioApi.mjs`.
- The Studio API is a same-origin Cloudflare Worker contract under `/studio/api`, with HttpOnly session cookies and CSRF on mutations.
- The Worker keeps its own D1 `users`, `sessions`, `roles`, and `user_roles` data and issues its own sessions.
- Supabase Auth issues a different JWT + refresh-token session. These are not interchangeable. A browser Supabase session cannot be treated as an authenticated Cloudflare Worker cookie session.
- Existing UI workspace data is local demo state. It must not be presented as server-backed or cross-tenant-secure.

## Supabase foundation

- `public.qabs_profiles` maps a Supabase Auth UUID to display data and an optional legacy D1 user identifier.
- RLS restricts profile SELECT/INSERT/UPDATE to `auth.uid() = id`.
- Client grants are column-scoped: the browser cannot set `legacy_user_id`.
- `private.qabs_user_roles` stores role assignments outside exposed schemas. Browser roles have no grants; only service_role can access it.
- Role keys: super_admin, admin, staff, customer, partner, store_owner, store_staff.
- No user records, D1 records, existing sessions, or customer data were migrated or modified.

## Required safe bridge before changing the login UI

1. Add a server-side Worker token-verification endpoint that accepts a Supabase access token and verifies it against the Supabase Auth server (never trust decoded browser claims alone).
2. Resolve the verified Supabase UUID to an explicit QABS identity mapping. Existing D1 users must be linked through an audited, collision-safe account-linking flow; never auto-link solely on an unverified email.
3. Assign privileged roles only through a trusted server/admin path. Never authorize from user-editable user_metadata or browser-supplied role fields.
4. Decide the canonical session model. Preferred migration path: Worker verifies Supabase identity and creates/revokes the existing HttpOnly QABS session, preserving current API contracts while identity migration proceeds.
5. Configure Worker secrets/bindings for the Supabase project URL and a server-only key with least privilege. Never put service_role/secret keys in Vite variables or browser bundles.
6. Add invitation/registration policy, email confirmation and recovery redirect URLs for the exact preview origin. Do not enable public sign-up until delivery and anti-abuse controls are tested.
7. Add integration tests for invalid/expired JWT, verified/unverified email, account-link collision, session issue/revoke, CSRF, role escalation, and user A/B tenant isolation.
8. Only after those tests pass, connect `AppContext` and protected routes to the verified session bootstrap. Preserve existing demo/local records and do not silently import them into real customer accounts.

## Release controls

- Preview/staging only until owner approval.
- No production deployment, DNS/payment changes, destructive migration, user deletion, D1 changes, or existing-account migration under this task.
- Supabase Auth is not yet enabled as the app's active login provider. The current Worker login remains the active path.
