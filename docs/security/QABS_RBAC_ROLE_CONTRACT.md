# QABS canonical role and permission contract

This contract is intentionally limited to the seven roles already present in the core D1 schema. It does not introduce or authorize a Compliance Officer role.

## Canonical role mapping

| D1 role key | Studio role | Intended scope |
|---|---|---|
| `owner` | `super_admin` | Platform owner; global preview administration |
| `admin` | `admin` | Operational administrator; explicitly permitted review actions |
| `staff` | `staff` | Staff identity; no platform-wide review or owner permissions |
| `customer` | `customer` | Customer identity |
| `partner` | `partner` | Partner identity |
| `store_owner` | `store_owner` | Store-owner identity |
| `store_staff` | `store_staff` | Store-staff identity |

Mapping is one-to-one. Unknown, malformed, case-mismatched, `support_agent`, and `compliance_officer` values fail closed. The guest-only local UI identity remains `merchant`; it is not a server role.

## Worker-enforced privileged permissions

| Permission | owner | admin | staff | customer | partner | store_owner | store_staff |
|---|---:|---:|---:|---:|---:|---:|---:|
| `platform:manage` | yes | no | no | no | no | no | no |
| `stores:review` | yes | yes | no | no | no | no | no |
| `templates:manage` | yes | no | no | no | no | no | no |

The Worker enforces `stores:review` on both the review queue and review mutation routes. Store draft list/create/edit/submit handlers continue to scope SQL operations to the authenticated user's `owner_user_id`; the UI's local visibility rules are not a security boundary.

No server-side permission is implied for UI-only demo actions. Support tickets, billing, staff administration, and other modules require their own authenticated Worker endpoints and permission checks before being treated as operational features.

## Data and migration policy

- The core D1 role CHECK constraint and seed catalogue already contain these seven roles.
- This change does not modify or apply a database migration.
- `compliance_officer` is not added because it is not an approved role in the current D1 contract.
- Never use UI role mapping as authorization. Every privileged API operation must check the authenticated server session role and resource/tenant scope.
