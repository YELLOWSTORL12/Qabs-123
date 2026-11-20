# QABS Cloudflare to GitHub Migration Register

Status: source capture and isolated preview validation in progress.
Canonical repository: `velouraa12-design/Qabs-123` (Private).
Cloudflare Pages project: `qabs-phase1-preview`.
Pages preview domain: `qabs-phase1-preview.pages.dev`.
Requested custom preview hostname: `preview.qabs1.store` (still served by its existing Worker route; no cutover performed).

## Safety rules
- GitHub is the source of truth for source code, configuration templates, infrastructure-as-code, database schemas, migrations, tests, and runbooks.
- Never commit API tokens, private keys, OAuth secrets, production .env files, customer records, database exports, or private R2 objects.
- Keep live Cloudflare data services and secrets in Cloudflare until a separately tested migration is approved.
- Do not delete Workers, Pages projects, D1 databases, KV namespaces, R2 buckets, routes, domains, or DNS records during source capture.
- No production deployment or DNS changes as part of this migration.
- Preserve rollback capability and document each resource's consumers before consolidation.

## Captured source

Worker source snapshots are stored under `infrastructure/cloudflare/workers/`. The capture includes application, auth, forms, formation, commerce, tenant-isolation and related preview Worker source folders. The capture does not include secret values, customer data, or live database contents.

The source files are archival snapshots. They have not all been independently built, deployed, or proven to replace their current runtime dependencies.

## Pages configuration observed 2026-11-20
- Project: `qabs-phase1-preview`
- Connected repository: `velouraa12-design/Qabs-123`
- Production branch: `main`
- Production deployments: **disabled**
- Preview deployment: successful on a branch dedicated to the consolidated preview.
- Pages custom domains: only `qabs-phase1-preview.pages.dev`.
- The requested `preview.qabs1.store` hostname remains associated with the existing Worker route; no route or DNS change was made.

## Runtime dependencies to preserve

- qabs-digital-portal-staging binds COMMERCE to qabs-stores and FORMATION to qabs-company-formation-page; it uses D1 and R2.
- qabs-stores binds FORMATION to qabs-company-formation-page and STUDIO to qabs-digital-portal-staging; it uses D1 and R2.
- qabs-auth-staging-20261115 uses a D1 database.
- qabs-forms uses qabs-forms-db.
- qabs-isolated-staging-worker-staging uses D1 and R2.
- qabs-unified-workspace-staging and its v2 variant bind to qabs-stores-acceptance-preview.
- portal.qabs1.store was previously associated with qabs-stores; do not repoint without an approved cutover plan.

## Remaining checklist
- [x] Make the canonical GitHub repository private.
- [x] Capture public default-branch snapshots and preserve public branch pointers.
- [x] Capture private default-branch snapshots that were safe to copy and preserve private branch pointers.
- [x] Capture Cloudflare Worker source snapshots without secret values.
- [x] Connect Pages to the canonical repository and deploy an isolated preview.
- [x] Add automated unit tests to CI.
- [ ] Review and import private non-default branch contents; determine whether Git history must be preserved.
- [ ] Re-read current D1, KV, R2 schemas/bindings and verify backups/restoration; do not export live data to Git.
- [ ] Validate authenticated flows, tenant isolation, XSS, CSRF, SQL injection, rate limits, uploads, webhooks and provider sandbox boundaries.
- [ ] Decide which runtime services can be safely consolidated into one application.
- [ ] Obtain explicit approval before routing `preview.qabs1.store` to Pages or retiring any Worker.
- [ ] Obtain explicit approval before deleting any source repository or runtime resource.

## Important distinction
A single GitHub repository and one Pages frontend do not automatically replace Workers, D1, KV, R2, service bindings, auth, email, or payment integrations. Consolidate application code where feasible, but retain required runtime services until their responsibilities have been safely absorbed and tested.


## Reconciliation checkpoint — 2026-11-20

The 23-Worker source comparison has been recorded in `WORKER_RECONCILIATION_2026-11-20.md`. The comparison reports 15 file-level matches, 2 partial captures, 3 Workers without dedicated folders identified, 2 incomplete comparisons, and 1 unreadable Worker. The three missing-folder findings are not proof of missing source; search the full repository and branch history before capturing or moving code.

This checkpoint was committed on an isolated organization branch. It does not change Cloudflare resources, deployment settings, DNS, routes, databases, buckets, or secrets.
