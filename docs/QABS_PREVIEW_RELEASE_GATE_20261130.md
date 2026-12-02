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
3. The isolated database contains one verified `admin` role row, but its credentials have not been used to validate an actual login. Privileged review is covered by Worker-module tests; authenticated browser acceptance with that admin identity is still outstanding.
4. The D1 Worker is deployed, but browser-level login, session, CSRF, tenant-isolation and store-lifecycle integration tests through the Pages service binding remain to be run.
5. The current Worker accepts `name`, `template_key`, and `attempt_id` for idempotent draft creation. The server generates the draft ID; a proposed subdomain is stored as draft content only and is not reserved.
7. The Pages project is now connected to `YELLOWSTORL12/Qabs-123`, with `fix/store-draft-contract-20261130` configured as its production branch. The current production-environment deployment must finish successfully and be verified on `preview.qabs1.store` before calling the preview fully released.
8. No real email, payments, custom domains, production DNS, Shopify settings, or production data are connected.

## Release policy

Do not merge PR #182 or enable production deployments from this checkpoint. Preview is the only permitted target until the remaining authentication, integration, security and acceptance gates pass and the owner explicitly approves production release.

## 2026-12-02 verification addendum

This addendum supersedes older preview deployment observations above where the stack has since changed. It does not waive the release blockers.

### Completed in the current preview branch

- PR #197 (authenticated storefront content API client) was merged into the Pages preview branch.
- PR #194 (correct Pages API alias routing) was merged into the store-draft contract branch. PR #193 was superseded because it duplicated the `/api` prefix and could generate `/studio/api/api/...`.
- PR #195 (isolated Studio preview Worker deployment) was merged into the store-draft contract branch. The preview deployment workflow now runs from `fix/store-draft-contract-20261130`.
- The isolated D1 migration `0001_store_draft_lifecycle.sql` was applied by Wrangler before the Worker deploy. It created `store_draft_lifecycle` and `store_draft_lifecycle_events`; existing draft/content rows were preserved (48 drafts, 6 content records; lifecycle tables started empty).
- The active preview Studio Worker is deployment `1c9030f7-95fc-42df-805f-acd368fd420a`, version `a1d4cbad-5216-4fdc-b115-0f904aed7c9d` (version 111), with 100% traffic. `workers_dev` is enabled only to provide a deployment target; no custom zone route was added, and protected endpoints remain session/CSRF gated. It uses only the isolated preview D1, `APP_ORIGIN=https://preview.qabs1.store`, and `APP_BASEPATH=/studio`.
- The preview Worker now supports authenticated draft create/list/read, content GET/PUT with optimistic revision checks, draft submission, owner/admin review queue, and approve/request-changes/reject decisions. Approval does not publish.
- Legacy `classic-store` drafts now receive an editable fallback content template. Draft content also persists the proposed subdomain in its JSON config; the owner-scoped draft list returns that slug after reload. A proposed slug is not a reserved domain.
- The workspace now loads the authenticated admin review queue and sends review decisions to the Worker. The UI explicitly states that approval does not publish or reserve a domain.
- Pages preview branch deployment for the integrated branch passed on commit `2d437ba48732abfcaca39c6957da55d0cb0c82a6`. The Pages project's production branch was then changed to `fix/store-draft-contract-20261130` so its custom domain remains the preview domain `preview.qabs1.store`; the new production-environment deployment is still pending verification.
- GitHub validation run #46802449920 passed all 165 tests, lint/type checks, Vite build, and the basic source secret scan. The dedicated Worker deploy workflow also passed its config/auth smoke checks.
- The legacy `qabs-1232` Worker preview build was disabled because its old `wrangler preview` command had no Worker entrypoint. This did not disable production builds or the separate Pages preview pipeline.

### Remaining release blockers

1. Public registration and email/Google login remain disabled. Do not enable them until email verification, session issuance, rate limiting, and provider delivery are tested end-to-end.
2. The isolated D1 contains one `admin` role row and 24 `client` rows (7 verified, 17 unverified), but no real login credentials were used or validated. Admin browser login and review acceptance remain unproven.
3. CI exercises the actual Worker module for draft create/list, CSRF, content persistence/revision conflicts, submission, review queue, and review decisions. Real browser tests through the Pages service binding are still required for login/session rotation, tenant isolation, and the complete customer-to-admin journey.
4. There is no publish endpoint or domain-reservation operation. An approved draft remains unpublished; no storefront is live from this lifecycle.
5. Email delivery, payments, custom domains, Shopify production, and customer-facing production data are not connected to this preview release.
6. The production portal remains on Worker `qabs-stores` and its separate commerce D1 schema. Do not point the preview Studio Worker at that database or deploy this preview Worker to production. A dedicated production Studio database, identity/session model, migration, backup, rollback and acceptance plan are required.
7. The Pages production-environment deployment on `preview.qabs1.store` must complete and its protected API responses must be checked before declaring the preview release ready.

### Production isolation audit — 2026-12-02

- The production domain portal.qabs1.store remains bound to Worker qabs-stores, deployment ae4c859e-7aa0-415d-8363-ab357e652cb7, version 44f8448a-098c-4dd9-8acb-c7b72ab838fe (100% traffic; created 2026-11-22). No production deployment was made during this repair.
- The production qabs-stores Worker currently has a STUDIO service binding to qabs-digital-portal-staging. The staging Worker is still configured for https://preview.qabs1.store and the isolated D1 database cb88d911-8b7f-45d3-b361-37d88f402333.
- The production D1 database 26464e53-52d2-45e1-8fa8-c3fd64dab074 contains the separate qs_* commerce schema and does not contain the Studio Worker tables users, sessions, store_drafts, or store_draft_content. It is not a compatible replacement for the staging Studio D1.
- Do not rebind the Studio Worker to the production commerce database or route production writes to the staging Worker. A production-ready Studio backend requires a separately designed production identity/session model, schema migration and data ownership plan, secret/binding review, backup, rollback and authenticated acceptance tests.


### Latest deployment verification — 2026-12-02 03:28 UTC

- The isolated Studio Worker is active on deployment `fe4cc8c3-6b03-424b-92b1-537960b1b1f1`, version `169edf75-a4eb-441e-a7d8-25ba8093ad41`, with 100% traffic. It remains bound to isolated preview D1 `cb88d911-8b7f-45d3-b361-37d88f402333`.
- D1 read-only role counts: 1 verified admin and 24 clients (7 verified, 17 unverified). No password or secret was read. The admin account's credentials have not been used for a real browser login.
- The Pages project `qabs-portal-preview` now uses `fix/store-draft-contract-20261130` as its production branch. Its newest production deployment is `c0779046-6ecc-4ee4-95ea-89919523d39e` for commit `44c09bb8aee89813c1590bc386a095be7a1dab1f`; at this checkpoint it was still queued. The previously canonical deployment still referenced the old branch, so the custom-domain alias must not be called verified until this new deployment reaches `success`.
- A direct Wrangler Pages deploy attempt was rejected with Cloudflare API error 10000 because the GitHub Actions `CLOUDFLARE_API_TOKEN` lacks Pages Edit permission. That temporary workflow was removed. Pages Git integration remains the intended deployment path; no secret was changed or exposed.
- PR #198, which targeted the former Pages production branch, was closed as redundant/dirty after the Pages project was re-pointed directly to the integration branch. PR #182 remains a Draft against `main`; it has not been merged.


### Latest repair checkpoint — 2026-12-02 03:35 UTC

- Worker deployment workflow completed successfully on 2026-12-02: isolated Worker deployment `1c9030f7-95fc-42df-805f-acd368fd420a`, version `a1d4cbad-5216-4fdc-b115-0f904aed7c9d` (version 111), is active at 100% traffic on `qabs-digital-portal-staging`. The migration step reported no pending migrations.
- Preview route smoke checks passed: `/studio/api/config` returned 200; unauthenticated `/me`, `/workspace-stores`, `/store-drafts`, admin review queue, draft submit, and review-decision routes each returned 401. This confirms the tested public auth boundary only; it does not prove successful authenticated sessions or the full browser lifecycle.
- Latest QABS Platform CI run on commit `edc89416f794dd7287d1ebf9daa4c2da7ea851af` passed: TypeScript/lint, 165 automated tests, application bundle build, and source secret-pattern scan.
- The Pages canonical production deployment is `3941fd17-ec23-48fa-9191-f5b42c8179b9`, commit `e581453d2898e6d7ef6367a306b1b188cd8c0d1f`, status `success`, with alias `https://preview.qabs1.store`. This deployment includes the selected-template persistence mapping; the subsequent `edc89416` and `4d9457ea` commits only corrected tests and updated release documentation. The current Pages project production branch is `fix/store-draft-contract-20261130`.
- The template mapper now preserves a supported `template_id` returned by the server and derives the matching theme; the CI regression test validates the technology template mapping.
- PR #182 remains Draft and unmerged. Production portal/Shopify/DNS/payment settings were not changed.

### Still blocked before preview acceptance or production

- The code-bearing Pages canonical deployment is successful and carries the `preview.qabs1.store` alias. The newest skipped deployment contained documentation-only changes; no new application bundle is waiting for publication.
- Perform authenticated browser tests with authorized test accounts for login/session/CSRF, customer ownership and cross-tenant isolation, submit/review/request-changes/resubmit, and final approval. Do not invent or expose credentials.
- Confirm a real owner/admin account can sign in and review a merchant's draft while preserving the merchant's identity in the queue.
- Complete the publish/domain-reservation lifecycle separately; approval does not make a store live.
- Keep public registration, email/Google login, payments, email sending, custom domains, Shopify production, and production database migrations disabled until their dedicated acceptance and rollback plans are complete.
