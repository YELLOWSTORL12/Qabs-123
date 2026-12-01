# QABS Canonical RBAC Role Matrix

Status: implementation alignment proposal; not a production authorization certification.
Scope: Studio auth role mapping and the current Worker routes backed by migrations 0001/0002.

## Canonical persisted roles

The D1 `roles.role_key` constraint and seed rows define exactly these roles:

| Persisted role | Studio UI role | Intended scope |
| --- | --- | --- |
| `owner` | `super_admin` | QABS platform owner controls; highest privilege |
| `admin` | `admin` | Operational administration where a Worker route explicitly allows owner/admin |
| `staff` | `staff` | Staff identity only; no implied admin or store-review rights |
| `customer` | `customer` | Own customer resources |
| `partner` | `partner` | Partner resources only; no customer/admin inheritance |
| `store_owner` | `store_owner` | Own stores and explicitly granted store resources |
| `store_staff` | `store_staff` | Explicitly assigned store resources only |

The UI retains legacy labels such as `merchant`, `support_agent`, and `compliance_officer` for existing local/mock types only. They are not accepted as persisted Studio roles. An unknown server role maps to `null` and the authenticated UI flow must fail closed.

## Current server-side enforcement observed in the Worker

- Session resolution accepts only the seven persisted role keys above and requires an active user, unrevoked session, and unexpired session.
- Store review queue and review mutations explicitly allow only `owner` and `admin`.
- Customer store-draft list/create/update/submit handlers scope records to the authenticated user's ID.
- The role check in the browser is presentation only; the Worker remains the authorization boundary.

## Important limitations

- The current `/studio/api/me` contract returns one effective scalar role. The presence of `user_roles` does not yet mean the UI receives a complete multi-role grant set. Do not claim dual-role workspace switching is implemented.
- `admin` and `staff` must remain distinct. Do not map `admin` to `support_agent`, and do not map `staff` to an administrator or reviewer.
- `compliance_officer` is not in the current D1 role constraint, seed set, or Worker session allowlist. Do not grant it by frontend mapping alone.
- Admin navigation may be shown to the `admin` role, but privileged controls remain disabled until the corresponding server APIs and audit behavior are complete.
- Super-admin-only local preview controls remain super-admin-only. A UI role change never authorizes a server action.

## Required follow-up before production

1. Define and test a canonical server permission matrix for every endpoint, not just UI navigation.
2. Decide whether multi-role grants are needed. If so, return verified server roles/capabilities and evaluate each API permission against grants; do not pick one role from a join with arbitrary precedence.
3. Add negative tests proving staff, customer, partner, store_owner, and store_staff cannot call admin/store-review routes.
4. Add positive tests proving admin can perform only the explicitly granted admin operations and owner-only operations remain owner-only.
5. Verify audit events, role revocation/session invalidation, and tenant isolation in an isolated D1 integration environment.
6. Do not apply migrations or deploy Workers/Pages as part of this documentation/code alignment change.
