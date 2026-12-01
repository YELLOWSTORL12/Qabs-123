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
