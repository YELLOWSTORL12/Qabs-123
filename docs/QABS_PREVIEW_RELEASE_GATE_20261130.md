# QABS Preview Release Gate — 2026-11-30

## Scope

This checkpoint covers the isolated preview stack only. The canonical source repository is `YELLOWSTORL12/Qabs-123`; the integration change is tracked in PR #182.

## Verified source and CI

- PR #182 contains the store lifecycle stack from the preceding review/API branches plus the client/Worker contract correction.
- GitHub Actions run #1416 (run ID `46340989620`) completed successfully.
- The successful workflow ran TypeScript/lint, automated tests, Vite build, and the repository's basic source secret-pattern scan.
- CI is not a hosted D1 integration test and is not a security audit.

## Isolated runtime provisioned

- Worker: `qabs-179-auth-preview`
- D1 database: `qabs-179-preview-20261130`
- D1 database ID: `a8cdb6bd-f39b-467f-9e09-0ee46a0a56d7`
- The Worker is a new isolated preview resource, with only this D1 database bound as `DB`.
- Worker environment: `preview`; allowed application Origin: `https://qabs-phase1-preview.pages.dev`.
- Worker has no production route, no production database binding, and no email or payment secrets.
- D1 schema tables and indexes are present. The seven expected role records are seeded. Users, sessions, stores, service requests and invoices are all empty.
- The existing `qabs-isolated-staging-worker-staging` Worker remains unchanged and remains bound to its older isolated database.

## Pages preview configuration

The existing Pages project `qabs-phase1-preview` now has a preview-only service binding:

- `STUDIO_API` → `qabs-179-auth-preview`
- Preview branch allowlist includes `fix/store-draft-contract-20261130`.
- Production deployments remain disabled.
- Production environment configuration was not changed, apart from preserving its existing `fail_open: true` value required by Cloudflare's project validation.

The Pages project has not yet produced a deployment for this branch. A direct Pages deployment request returned Cloudflare error 8000032 (`Unable to find a branch with the provided name`). Inspection shows the Pages project's GitHub source still reports the former personal owner `velouraa12-design` (owner ID `350841917`), while the canonical repository is owned by the `YELLOWSTORL12` organization (owner ID `353515879`). Cloudflare's project update API accepted the preview branch allowlist but ignored attempts to change this source owner. The project must be reconnected to the organization repository through Cloudflare's GitHub integration before branch builds can work. Production deployments remain disabled.

## Explicit release blockers

1. Public registration is intentionally disabled (HTTP 503) until email verification is implemented.
2. Password recovery is intentionally disabled (HTTP 503) until a secure one-time-token email workflow is implemented.
3. No owner/admin account exists in the isolated database; privileged store-review flows therefore cannot yet be exercised end-to-end.
4. The D1 Worker is deployed, but browser-level login, session, CSRF, tenant-isolation and store-lifecycle integration tests through the Pages service binding remain to be run.
5. The current Worker does not support template metadata or an idempotency key for store creation. The client sends only the supported `name` field and uses the server-generated `id` and `slug`.
7. The Pages preview branch cannot currently build because the GitHub integration is tied to the former personal owner rather than the canonical organization repository; reconnect the Cloudflare Workers & Pages GitHub app to `YELLOWSTORL12/Qabs-123`.
8. No real email, payments, custom domains, production DNS, Shopify settings, or production data are connected.

## Release policy

Do not merge PR #182 or enable production deployments from this checkpoint. Preview is the only permitted target until the remaining authentication, integration, security and acceptance gates pass and the owner explicitly approves production release.

## 2026-12-02 verification addendum

This addendum supersedes older preview deployment observations above where the stack has since changed. It does not waive the release blockers.

### Completed in the current preview branch

- PR #197 (authenticated storefront content API client) was merged into `fix/store-api-alias-rewrite-20261202` at merge commit `e929b9f9e5da9281931b0aa3280d9016e621b183`.
- The Pages project `qabs-portal-preview` built and deployed that merge commit successfully (deployment `5e0f1cec-7f75-4068-8c0c-63010d145fa1`). This is the QABS preview Pages project; it is not the separate production customer portal or a production DNS change.
- The current preview Studio Worker workflow uploaded version `a8251e1b-007c-4c9e-811f-b0c4c4b1616d` with the isolated `qabs-digital-portal-staging-db` D1 binding. Wrangler reported `No deploy targets`, so the workflow does not prove that this version became the active routed version; the HTTP smoke checks below prove only the observed endpoint responses.
- The preview smoke checks passed: `/studio/api/config` returned HTTP 200; unauthenticated `/studio/api/me`, `/studio/api/workspace-stores`, and `/studio/api/store-drafts` each returned HTTP 401. This verifies the public config route and authentication boundary only; it is not a successful authenticated user journey.
- The store draft client now sends the Worker-supported `name`, `template_key`, and UUID `attempt_id` fields; the app reads the Worker `drafts` list and consumes the canonical top-level draft ID. Missing server slugs are rendered as deterministic UI-only placeholders and must not be treated as reserved or published domains.
- Client contract and draft-mapping tests were updated. The latest validation and Pages checks on the merged PR completed successfully.

### Remaining release blockers

1. Registration, email login and Google login remain disabled in the preview Worker. No real user can yet complete a normal sign-up/login journey in this environment.
2. Password recovery and verified email delivery are not implemented end-to-end.
3. No isolated owner/admin identity has been provisioned and tested; privileged review/approval actions are not proven.
4. Authenticated browser-level tests remain required for login/session rotation, CSRF, tenant isolation, draft create/list/read, submission/review/approval, and cross-user denial.
5. The current Worker draft endpoint creates and lists drafts, but this alone does not establish a complete store lifecycle or a published storefront. Review/approval/publish operations must be implemented and verified before claiming that lifecycle is complete.
6. The Cloudflare Workers Builds check associated with the legacy `qabs-1232` trigger still reports a failure. The inspected trigger was deleted and its stale command was `npx wrangler preview`; the separate GitHub `deploy-preview` workflow succeeded and its HTTP smoke checks passed. Do not treat the stale check as a successful Worker build, and do not re-enable the deleted trigger without a corrected Worker-specific configuration.
7. No real email, payment provider, custom domain provisioning, production DNS, Shopify changes, or production customer data are connected.
8. The Pages project deployment above is only the QABS preview project. The separate `portal.qabs1.store` production customer portal has not been changed by this work.

### Release decision

Preview Pages and isolated Studio Worker deployment are updated. The authenticated business workflow is not release-ready. Keep PR #182 and remaining integration work unmerged into `main`; do not promote this preview branch to the production customer portal until every blocker above has passing evidence and the production-specific Worker/bindings have been separately reviewed.
