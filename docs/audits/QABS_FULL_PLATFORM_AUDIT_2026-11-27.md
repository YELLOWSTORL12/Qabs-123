# QABS Full Platform Audit — 2026-11-27

## Scope and safety

Read-only review of the canonical repository `YELLOWSTORL12/Qabs-123`, its active root React application, selected open PRs, Cloudflare Worker routes/settings/deployments, and D1 schema metadata. No source runtime code, customer rows, D1 schema, R2 objects, Worker bindings, secrets, routes, DNS, Shopify settings, payments, or production resources were changed.

Audit branch: `audit/qabs-full-platform-20261127`
Base: `main` at `0dbb0c9f7e8813b9858e5b61aebd8fd8f2d8bde4`

## Executive decision

**NO-GO for real customer data, public beta, production launch, payment activation, and sensitive document uploads.**

The root application is still a local/demo business-data application. Authentication calls are present in the React context, but the rest of the business modules are not hydrated from the authenticated API. The current Worker routed to `staging.qabs1.store/*` is deployed as an interactive UI-only preview and has no D1/R2/service bindings in its active settings. Do not connect the root application to that Worker as though it were a functioning backend.

## Verified findings

### 1. Repository and application

- Canonical repository is private; default branch is `main`.
- Audited main commit: `0dbb0c9f7e8813b9858e5b61aebd8fd8f2d8bde4`.
- Single React root: `src/main.tsx` → `src/App.tsx` → `src/context/AppContext.tsx`.
- `AppContext.tsx` initializes companies, stores, products, orders, customers, tickets, staff, subscriptions, invoices, commissions and refunds from `src/data/mockData.ts`.
- Workspace business data is written to browser local storage under `qabs_workspace_data_v1`. This is not authoritative, shared, or secure multi-tenant persistence.
- `studioApi.mjs` exists and the context calls it for session/profile and login-related flows. The business data collections and mutations remain local state; there is no complete API hydration/write-through for those modules.
- The API client defaults to `/studio/api` and allows `portal.qabs1.store`, localhost and 127.0.0.1. It does not allow `staging.qabs1.store`.
- The context's role-switch handler now refuses UI role changes. The remaining client-side `canAccessStore` helper is explicitly only a local demo guard and must not be treated as a security boundary.
- Package scripts include `lint`, `test`, `build`, and `smoke:preview`; no full authenticated E2E command is defined in the root package scripts.

### 2. Current Cloudflare Staging route and Worker

- Zone `qabs1.store` is active.
- `staging.qabs1.store/*` currently routes to Worker `qabs-isolated-staging-worker-staging`.
- Active deployment is 100% on Worker version **68**, version ID `df740a0a-4c7e-4161-8772-d4260302ee52`, created 2026-11-27 17:09 UTC.
- Active deployment annotation explicitly says: interactive UI-only preview; login API and payment disabled.
- Active Worker settings return an empty `bindings` array. There is no active D1, R2, or service binding on this Worker version.
- Version 65 previously carried PR #164 metadata and the isolated D1 configuration, but it is no longer active. A direct version-detail read confirms version 65 had D1 `DB` → `qabs-isolated-staging-db-20261110`, R2 `ARTIFACTS` → `qabs-isolated-staging-artifacts-20261110`, and service bindings to the recovered commerce, dashboard and formation Workers. Version 68 has zero bindings. The current deployment therefore removed the API/data bindings that existed in version 65; do not assume they survived the later UI-only versions.
- Consequently, the current Staging route is not an authenticated, D1-backed business API environment despite its route name and the presence of backend source elsewhere in the repository/account.

### 3. Other Cloudflare resources and boundary risks

- `portal.qabs1.store/*` routes to `qabs-123-preview-c31cc600`; the portal root also has a more-specific route to `qabs-portal-home-20261111`.
- `portal.qabs1.store/studio/formation*` has a more-specific route to `qabs-company-formation-page`.
- The custom Worker domain inventory maps `portal.qabs1.store` to `qabs-stores` in the `production` environment. Treat this as production-connected and do not mutate it as part of Staging work.
- The `qabs-digital-portal-staging` Worker is present, but its existence does not prove that the current Staging hostname invokes it.
- Multiple isolated D1 databases and R2 buckets exist. Resource presence is not proof of correct bindings, runtime invocation, tenant isolation, or backup recoverability.

### 4. D1 schema inventory (schema-only SELECT)

Read-only `sqlite_master` queries confirmed:

- `qabs-isolated-staging-db-20261110`: 37 tables, including `staging_users`, `staging_sessions`, `staging_tenants`, `staging_tenant_members`, `staging_requests`, `staging_stores`, `staging_products`, `staging_orders`, `staging_documents`, `staging_invoices`, `staging_subscriptions`, `staging_credits`, and `staging_ai_usage`.
- `qabs-isolated-staging-stores-db-20261126`: 18 tables, including store access/configuration, stores, products, orders, customers, media and audit tables.
- `qabs-services-phase2-test-20261124`: 17 tables, including users, sessions, MFA assurance, project workspaces/memberships, requests, messages, files, events and team permission tables.

Cloudflare D1 list metadata reported `num_tables: 0` for these databases, but the actual schema query returned tables. Use schema query results, not the list metadata, when describing table existence. No customer data rows were selected or modified.

### 5. Version-65 source review (code-level, not a live runtime test)

The exact Worker commit recorded in version 65 is `faf24b04f5afa0ae7ab6227645e10f68377f468f`. Its source is present under `infrastructure/cloudflare/workers/qabs-isolated-staging-worker-staging/`.

- `entrypoint.mjs` requires the isolated runtime guard, delegates `/recovered-formation/*`, `/recovered-dashboard/*` and `/recovered-commerce/*` to the three service bindings, and exposes auth, platform, native-store and commerce route handlers.
- Authentication routes in that Worker are `/api/auth/csrf`, `/api/auth/login`, `/api/auth/signup`, `/api/auth/logout`, and `/api/auth/me`. The workspace HTML is only a minimal authenticated shell; it explicitly marks requests, documents and stores as not enabled.
- The Worker uses a same-origin CSRF double-submit cookie and a server-side hashed session token. The code review does not prove that the current root React app's session/profile contract matches this response shape.
- The Worker source has a hard-coded upstream static frontend origin at `ea74cc86.qabs-portal-preview.pages.dev`; this is the intended static shell proxy for that version, not evidence that the current `staging.qabs1.store` root UI has the same source.
- The source manifest guard requires exactly one isolated D1 binding, one isolated R2 binding, and three named recovered Staging service bindings. Version 65's recorded binding set matches those requirements.
- No current commit SHA is attached to version 68's annotations (it was uploaded by Wrangler with only a UI-only message). The exact source commit and artifact for version 68 still need to be identified before a safe rollback or re-upload can be prepared.

**Important:** this is a source review of the version-65 commit, not a live API/authentication test. Do not treat the presence of route handlers or passing unit tests as proof of browser E2E, tenant isolation, or production readiness.

### 5. Open PR checkpoints requiring reconciliation

- **#164**: describes isolated Staging store creation and a previous version-65 deployment with D1. The active Worker has since moved to version 68 UI-only with no bindings.
- **#161**: formation catalog and tenant-scoped requests were deployed to an earlier Worker version; its own notes say authenticated browser E2E was not completed.
- **#160 / #157**: customer workspace UI is not proof of persistent server-backed data; #160 explicitly relies on synthetic API responses for UI checks.
- **#165**: formation catalog and local workflow tests; D1 persistence, real sessions, R2 document safety and notifications are deferred.
- **#166 / #167**: Phase 2 isolated D1 schema and guarded seed workflow are Draft and not deployed/dispatched; HTTP E2E and real D1 persistence acceptance remain incomplete.
- PR branches and deployments are separate state. Do not merge stacked PRs or upload old PR source over a newer Worker without an exact commit/binding/route reconciliation.

## Release blockers

1. **Runtime contract:** choose one Staging Worker as the API gateway and prove its active version, D1/R2 bindings, route prefix, allowed origin, and session model. Current version 68 is UI-only.
2. **Authentication:** verify login, logout, session invalidation/expiry, CSRF, origin policy, invitation/registration policy and server-derived roles against the chosen isolated runtime.
3. **Customer workspace:** replace mock/local business collections with typed server API hydration and persistence. Keep only harmless preferences in browser storage.
4. **Tenant isolation:** test two synthetic tenants across every read/write/download path; derive tenant/owner identity from the authenticated session only.
5. **Stores:** connect create/list/read/update draft operations to the isolated store API. Keep publication, domains, payments and commerce provisioning disabled.
6. **Formation and services:** reconcile catalog and request APIs; preserve draft/approval/manual execution semantics; no government filing or external provider calls.
7. **Documents:** current service attachment flow requires quarantine, malware scanning, encryption at rest, strict authorized downloads, retention and deletion controls before sensitive uploads.
8. **Finance:** invoices, subscriptions, payment status, refunds, commissions and AI credit ledgers must be server-authoritative and auditable. No real charge/settlement.
9. **Administration:** server-side permission matrix, reviewer grants, reauthentication, audit events and cross-tenant denial tests.
10. **Support and notifications:** persistent tickets/messages and reliable notification delivery with idempotency and privacy controls.
11. **Quality and operations:** automated contract tests, authenticated E2E, mobile/desktop RTL/LTR checks, backup/restore proof, monitoring, rate limits, rollback and accurate release banners.
12. **Business/Shopify boundaries:** keep Shopify live checkout/theme/DNS, payment credentials, production portal routes and provider integrations unchanged until separately approved.

## Recommended implementation sequence

### Phase 0 — baseline and target freeze
- Freeze the active Staging target and capture its exact Worker version, bindings, route ownership and D1/R2 IDs.
- Compare version 68 with the last known API-enabled version 65 and determine whether restoring API capability requires a deliberate reviewed source release or a separate API gateway.
- Create a sanitized binding/route contract document; never include secret values.

### Phase 1 — backend foundation
- Select the isolated D1/R2 pair and one Worker entrypoint.
- Define one versioned API contract, cookie session model, CSRF and CORS/origin policy.
- Add contract tests and synthetic two-tenant isolation tests before connecting business UI.

### Phase 2 — customer workspace
- Connect session/profile first, then requests and service catalog, then store drafts.
- Remove mock data as an implicit fallback for authenticated users; label any demo mode explicitly.
- Keep business data out of localStorage.

### Phase 3 — remaining modules
- Formation/services and private documents.
- Store catalog and commerce entities.
- Administration, staff, permissions and audit.
- Billing, invoices, subscriptions and AI credits (read-only until ledger verified).
- Support, messages and notifications.

### Phase 4 — acceptance and release
- Run lint, unit, API contract, authenticated E2E, isolation, document safety, restore and RTL/LTR tests on disposable synthetic data.
- Keep private beta NO-GO until every release blocker has recorded evidence and the owner separately approves the exact deployment target.

## Explicit non-actions

No merges, deployments, Worker uploads, D1 migrations or writes, R2 writes, DNS/route changes, secret changes, payment activation, Shopify changes, customer invitations, or deletion were performed. This audit document is the only repository change on the isolated audit branch.


## 6. Follow-up deployment-source and API-contract check

A second read-only check on 2026-11-27 retrieved Worker version metadata and the version-65 source contract.

- Version 68 metadata identifies the upload source as `wrangler`, but its annotations contain no repository URL, commit SHA, PR number or build artifact identifier. Its active deployment is 100% on version 68. The exact Git source/artifact for version 68 is therefore **not attributable from the available Cloudflare version metadata**.
- A version-content read returned a large bundled `preview.mjs` payload with packed/compressed content. It does not expose a verifiable source commit or a clean source tree suitable for a safe reconstruction. No attempt was made to upload or roll back from it.
- Version 65 is explicitly attributable to commit `faf24b04f5afa0ae7ab6227645e10f68377f468f` and PR #164, but its source is a minimal standalone portal shell. Its workspace explicitly labels service requests, documents and stores as not enabled. Restoring version 65 verbatim would not restore the full React customer workspace.
- The version-65 runtime guard expects a specific D1/R2 pair and three recovered service bindings. Its manifest validator is intentionally restrictive and does not permit service bindings in the staging manifest, while the recorded version-65 runtime version had three service bindings. This inconsistency must be resolved in a reviewed manifest/guard design before rebuilding; do not bypass the guard or manually attach bindings.
- The active React client `src/services/studioApi.mjs` defaults to `/studio/api` and its allowed-host list excludes `staging.qabs1.store`. It expects routes such as `/auth/register`, `/auth/password/forgot`, `/auth/password/reset`, `/requests`, `/project-workspaces`, `/workspace-store-options`, `/workspace-stores`, `/store-drafts`, and `/services/catalog`.
- The version-65 Worker auth handler exposes `/api/auth/signup` (not `/api/auth/register`) and its minimal shell does not implement the React workspace data APIs listed above. The root client and version-65 Worker are therefore not a drop-in compatible deployment pair.
- The React API client also expects a CSRF token returned from `/me` and sends it as `X-CSRF-Token`; the Worker source uses a same-origin CSRF double-submit cookie design. The exact browser contract must be tested and aligned rather than assumed.

### Deployment decision after follow-up

**Do not deploy version 65 over version 68 and do not upload a speculative hybrid.** The current staging UI would be replaced by a minimal shell, while the React client would still be unable to use the Worker as its complete backend. Version 68's source provenance is not established, so it is not safe to synthesize a replacement from its packed preview payload.

The next safe implementation unit is a dedicated Staging API adapter/release on an isolated branch: define the React-facing routes and response schemas, align CSRF/session semantics, add automated contract tests, preserve the current UI artifact, and validate all bindings against an explicitly approved isolated manifest. Only after those checks pass should a new Worker version be uploaded to Staging. No Cloudflare runtime changes were made in this follow-up.
