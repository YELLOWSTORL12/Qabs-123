# QABS Unified Account and Multi-Role Authorization

Status: implementation specification; not deployed.
Branch: feat/unified-account-roles-20261122

## Product decision

QABS has one account identity and one authentication lifecycle per person: one normalized email identity and immutable user ID, one server-managed session, and one registration/login/logout/password-recovery surface. A user may hold both customer and administrative capabilities. This is not two accounts and not a client-side role switch.

## Verified current baseline

- Studio uses same-origin /studio/api routes, HttpOnly session cookies, and CSRF tokens.
- The portal Worker currently reads a single users.role field; GET /api/me returns that scalar role.
- New registrations are created with role client.
- Studio maps only the seven persisted D1 roles explicitly: owner → super_admin, admin → admin, staff → staff, customer → customer, partner → partner, store_owner → store_owner, and store_staff → store_staff. Unknown or unpersisted roles fail closed.
- Admin navigation is shown only for the server-assigned owner/admin effective role; privileged tools remain unavailable until server-backed admin APIs are complete.
- Thus a shared login already exists, but simultaneous customer + admin capabilities are not implemented end-to-end.

## Target additive data model

Preserve the existing users table, IDs, password hashes, sessions, and customer-owned records. Add a role-grant table rather than overloading one scalar role:

```sql
CREATE TABLE IF NOT EXISTS user_role_grants (
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  role TEXT NOT NULL CHECK (role IN ('customer', 'admin', 'super_admin', 'support_agent', 'compliance_officer')),
  granted_by TEXT REFERENCES users(id),
  granted_at TEXT NOT NULL,
  revoked_by TEXT REFERENCES users(id),
  revoked_at TEXT,
  reason TEXT,
  PRIMARY KEY (user_id, role)
);
CREATE INDEX IF NOT EXISTS idx_user_role_grants_active
  ON user_role_grants(user_id, revoked_at);
```

Migration/backfill:
1. Backfill existing client users to customer.
2. Backfill existing admin users to admin; preserve super-admin semantics only where explicitly verified from trusted server-side records.
3. Never infer admin status from email, display name, client payload, or local storage.
4. Do not merge duplicate identities automatically. Linking must prove control of both identities and preserve ownership references.
5. Keep users.role during compatibility rollout; do not drop or rewrite it in this migration.

## Server authorization contract

- Derive active roles from database grants on every authenticated request or a safely invalidated server-side cache.
- GET /studio/api/me returns { id, email, roles, capabilities, csrfToken }; keep a documented legacy role field during migration only.
- Customer data stays owner/tenant scoped. Admin UI access must not silently widen customer endpoints.
- Admin APIs independently enforce admin or super_admin grants server-side; hiding buttons is not authorization.
- Only an existing super_admin may grant/revoke admin or super_admin. Actors cannot grant themselves privileges.
- Grant/revoke operations are transactional and append immutable audit events with actor, target, role, reason, timestamp, and outcome.
- Revoking privileged roles invalidates active sessions or increments a server-side auth-version checked on each request.
- Never accept role arrays from registration, profile updates, browser storage, or client-controlled fields.

## Frontend contract

- Keep one login/register/recovery surface and one authenticated session.
- Add roles: UserRole[] to the server profile and app user model.
- Render customer workspace when customer is present.
- Render admin workspace when admin or super_admin is present.
- For dual-role users, provide an in-session workspace switcher; switching changes only the active view, never identity or grants.
- Remove client-side switchRole behavior that can manufacture or elevate authorization. It may select only an already-authorized view.
- Preserve customer pages and owned resources when navigating between workspaces.

## Required tests before merge

1. Registration creates exactly one identity with customer role only.
2. Login and password recovery preserve the same user ID and grants.
3. A dual-role account sees both workspaces without re-authentication; user ID and session remain unchanged.
4. Customer cannot call admin APIs, even by editing browser state or constructing requests.
5. Customer cannot grant themselves admin or submit roles during registration/profile updates.
6. Only super-admin can grant/revoke admin; self-escalation and non-super-admin escalation return 403.
7. Role changes are audited and take effect immediately; revocation invalidates privileged sessions.
8. Customers cannot read or mutate one another's requests, stores, documents, invoices, or subscriptions.
9. Existing accounts retain IDs, ownership, and working login after migration.
10. CSRF, origin, rate-limit, and cookie protections remain intact.

## Rollout gates

- Implement/test only against dedicated isolated staging D1/R2.
- No staging Worker may call live qabs-stores or other production commerce bindings.
- Do not migrate production users or alter production service bindings in this branch.
- Do not enable payments, alter DNS, or deploy to production under this change.
- Merge only after CI, migration tests, role-escalation tests, and tenant-isolation tests pass.


## Separate workspaces: customer dashboard vs administration dashboard

The two dashboards are intentionally distinct products/views, not one blended dashboard:
- Customer dashboard: personal profile, own requests, stores, invoices, documents, subscriptions, and customer support.
- Administration dashboard: separate admin navigation and operational overview for managing customers, requests, stores, services, invoices, settings, staff permissions, and audit records.
- Both dashboards use the same account ID and authenticated server session. A dual-role user can move between them through an explicit workspace switcher without logging out or signing in again.
- A customer-only account never sees or enters the administration dashboard; direct URL/API access is rejected by server authorization.
- The admin dashboard must not inherit customer data access globally: each customer record opened by an administrator is governed by a separately authorized admin operation and audited where appropriate.
- Keep dashboard routes/layouts/navigation separate so the admin experience can evolve independently from the customer portal.
