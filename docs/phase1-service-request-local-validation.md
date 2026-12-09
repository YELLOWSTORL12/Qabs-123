# QABS Phase 1 — local validation boundary

## Included
- Added 13 bilingual company-formation entries from the selected catalog portion of PR #161 to the existing `qabs-digital-portal-staging/catalog.mjs` export. Existing `services-api.mjs` already consumes this export and contains draft creation/update, explicit submission, owner-scoped request reads, staff queue and event history.
- Did not copy PR #161 standalone UI, packed UI, isolated Worker entrypoint, Wrangler configuration or store entry.
- Added a storage/provider-agnostic local workflow reference module and synthetic tests for draft save, submit, decision recording, customer isolation and explicit reviewer permission.
- No prices, payment behavior, Checkout, DNS, Worker bindings, environment variables, deployed routes or customer records changed.

## Local tests
Run:
```sh
node --test tests/company-formation-catalog-phase1.test.mjs tests/service-request-workflow.test.mjs
```
Tests use synthetic actors and in-memory state only. They do not call D1, R2, email, payment providers, government filing services or deployed environments. They do not prove a published end-to-end flow.

## Deferred to Phase 2 — real connections
| Item | Required connection | Test environment | Evidence required |
|---|---|---|---|
| Persist drafts, submissions, decisions and events | D1 schema/table review, tenant/owner keys, revision/transaction rules, migration plan and isolated DB binding | Separate local/test D1 DB, then separately approved staging test | Create/update/submit/decide/reload across independent requests; audit consistency; stale-revision conflict; prove no production rows changed |
| Customer/admin identity and sessions | Existing server-auth middleware, verified account IDs, staff role/permission grants, expiry and revocation | Synthetic identities and isolated auth test environment | Customer A cannot read Customer B; anonymous requests rejected; unprivileged staff denied; authorized reviewer allowed; expiry/logout verified |
| Document upload and review | Private R2 bucket, short-lived authorization, metadata, size/type allowlist, malware scanning/quarantine and retention policy | Dedicated non-production R2 bucket with synthetic files | Owner-only access; cross-owner denial; invalid MIME/signature and oversized files rejected; malware sample quarantined; upload/review/download audit |
| Email and in-app notifications | Approved sender/domain, secret binding, localized templates, provider sandbox and retry/idempotency policy | Provider sandbox or mock transport | Submit/request-info/approve/reject notifications; retry does not duplicate; delivery/failure logged without document contents |
| Full lifecycle | Combined API, D1, auth, R2 and notification adapters | Isolated staging only after separate explicit approval | E2E from synthetic customer submission through reviewer decision and customer status/notification; role matrix and negative-path evidence |

## Visual boundary
Catalog entries use the existing service-card/form renderer and field metadata. No new component, CSS, icon, color, typography, layout, navigation item or shared page copy was added. If the existing renderer cannot display any field without a new visual element, stop and seek approval.

## Out of scope
Stores, products, commerce orders, themes/templates, shipping, domains, store publishing, subscription billing, real payments, Checkout, DNS, deployment and production data.
