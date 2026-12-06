# QABS Canonical Role and Permission Matrix

Status: proposed implementation for review; no live account roles or database grants were changed.

## Canonical server role catalogue

The current D1 schema, Worker session query, and Studio mapping use exactly these seven server roles:

| D1 role | Studio role | Allowed capability in the current Worker |
|---|---|---|
| `owner` | `super_admin` | Own store drafts; global store review queue and review transitions |
| `admin` | `admin` | Global store review queue and review transitions; no store-draft creation |
| `staff` | `staff` | No store-draft or global store-review endpoint access |
| `customer` | `customer` | Own store drafts: list, create, update, submit |
| `partner` | `partner` | Own store drafts: list, create, update, submit |
| `store_owner` | `store_owner` | Own store drafts: list, create, update, submit |
| `store_staff` | `store_staff` | No store-draft or global store-review endpoint access until scoped store-membership APIs exist |

`compliance_officer`, `merchant`, and `support_agent` are not accepted as server roles by this authentication contract. Unknown, malformed, or unapproved values fail closed. The UI may retain local legacy types where required by mock-only components, but `mapServerRole` never maps those legacy values from a server session.

## Enforcement rules

- Worker authorization is authoritative; hiding a navigation item is not a security boundary.
- Store review queue and review transitions are restricted to `owner` and `admin`.
- Store-draft endpoints are restricted to `owner`, `customer`, `partner`, and `store_owner`, and every data query/update remains scoped by `owner_user_id = session user id`.
- `staff` and `store_staff` are denied from these endpoints until explicit least-privilege support/ticket or store-membership APIs are implemented and tested.
- An account with multiple role grants is represented by one effective session role. Selection is deterministic: `owner`, `admin`, `store_owner`, `customer`, `partner`, `store_staff`, then `staff`. This preserves a customer's own-store capability without elevating staff to admin.
- No role can be assigned by the browser. Role assignment remains a server/database administrative operation and must be separately audited.

## Explicitly out of scope

This change does not implement full staff ticket permissions, store-member assignment, organization membership, service-request review, billing administration, or document access. Those require dedicated resource-scoped endpoints and tests. No migration is required because the existing D1 role constraint already contains the seven canonical roles.

## Validation still required

Automated policy tests validate D1/Worker/Studio role-list parity, mapping, and the endpoint permission matrix. Before deployment, run the same positive and negative checks against a dedicated isolated D1 and browser E2E sessions for all seven roles. Do not apply schema changes to any live database as part of this PR.

## Preview deployment contract

- The customer-facing preview is built by the Cloudflare Pages project `qabs-portal-preview`.
- The Pages production branch remains `fix/store-draft-contract-20261130`, which serves the preview hostname `preview.qabs1.store`; this PR branch is configured as a separate Pages preview deployment.
- `wrangler.jsonc` remains Pages-only. Worker-only `previews` and `assets` fields must not be added to that file because Pages rejects them.
- Branch-specific Workers Builds triggers run the application build check only and intentionally skip Worker deployment. The `qabs-1232` production Worker remains untouched.
- No production DNS, Worker route, live database, email delivery, or payment configuration is changed by this PR.
