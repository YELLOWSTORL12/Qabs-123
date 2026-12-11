# QABS Supabase Auth integration — staged plan

Status: Supabase identity foundation provisioned and verified in project `vgdavgznubdvrklsxbkk`. Frontend login has NOT been switched and no deployment has occurred.

## Current verified application architecture

- The canonical app is React + Vite; entrypoint is `src/main.tsx`, root is `src/App.tsx`.
- Shared identity state and login lifecycle are in `src/context/AppContext.tsx`.
- Login, registration, recovery, logout and initial session restore currently call `src/services/studioApi.mjs`.
- The Studio API is same-origin under `/studio/api`; it relies on HttpOnly QABS session cookies and CSRF for mutations.
- The Worker maintains D1 `users`, `sessions`, `roles`, and `user_roles`, and creates its own sessions.
- `App.tsx` switches between LandingView and PortalView based on local `mode`; `/login`, `/signup` and `/forgot-password` currently open the AuthModal. There is no centralized authenticated route guard at this root level. A route guard must check the server-confirmed identity before rendering workspace-only views.
- `AppContext` initializes as a guest and calls `studioApi.me()` on mount; a failed request leaves the visitor as guest. Its workspace entities are local browser demo state, not a production multi-tenant data layer.
- Supabase Auth JWT/refresh sessions are not interchangeable with the current Worker HttpOnly cookie session. A browser Supabase session alone cannot authorize existing Worker endpoints.

## Supabase foundation

- `public.qabs_profiles` maps a Supabase Auth UUID to display data and an optional legacy D1 user identifier.
- RLS restricts profile SELECT/INSERT/UPDATE to `auth.uid() = id`.
- Client grants are column-scoped: the browser cannot set `legacy_user_id`.
- `private.qabs_user_roles` stores role assignments outside exposed schemas. Browser roles have no grants; only `service_role` can access it.
- Role keys: super_admin, admin, staff, customer, partner, store_owner, store_staff.
- No user records, D1 records, existing sessions, or customer data were migrated or modified.

## Required safe bridge before changing the login UI

1. Add a server-side Worker token-verification endpoint that accepts a Supabase access token and verifies it against the Supabase Auth server (never trust decoded browser claims alone).
2. Provide an explicit account-linking flow. The user must first prove control of the existing QABS account using its current authenticated session, then present a valid Supabase identity with a verified email matching that account. Record the UUID-to-D1-user mapping with an audit event and reject collisions. Never auto-link on an unverified email or trust a browser-supplied user ID.
3. After linking, the Worker validates each Supabase token and maps it to the linked D1 identity, then creates/revokes the existing HttpOnly QABS session. This preserves current API contracts while identity migration proceeds.
4. Assign privileged roles only through a trusted server/admin path. Never authorize from user-editable `user_metadata` or browser-supplied role fields. Reconcile the private Supabase role table with the existing Worker role policy before enabling admin access.
5. Configure Worker secrets/bindings for the Supabase project URL and least-privilege server-side verification credentials. Never put `service_role`/secret keys in Vite variables or browser bundles.
6. Confirm Supabase email confirmation, SMTP delivery, password recovery and exact preview redirect URLs. Do not enable public sign-up until delivery and anti-abuse controls are tested.
7. Add tests for invalid/expired JWT, verified/unverified email, account-link collision, account linking without a current QABS session, session issue/revoke, CSRF, role escalation, guest route denial and user A/B tenant isolation.
8. Only after those tests pass, connect `AppContext` and add a loading-aware protected-route boundary around PortalView and all workspace-only screens. Preserve existing local demo records and do not silently import them into real customer accounts.

## Implementation order

- Phase A (done): additive Supabase profile/role foundation and RLS.
- Phase B (next): Worker identity verification, explicit account linking and QABS session exchange; D1 migration must be additive and preview-only.
- Phase C: Supabase client integration and AppContext session bootstrap, keeping existing login fallback until verification passes.
- Phase D: loading-aware workspace route guard and server-side authorization tests.
- Phase E: preview end-to-end tests, owner review, then separately approved deployment.

## Release controls

- Preview/staging only until owner approval.
- No production deployment, DNS/payment changes, destructive migration, user deletion, or existing-account migration under this task.
- Supabase Auth is not yet enabled as the app's active login provider. The current Worker login remains the active path.
