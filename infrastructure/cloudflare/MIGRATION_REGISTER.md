# QABS Cloudflare to GitHub Migration Register

Status: inventory and controlled migration in progress.
Canonical repository: https://github.com/velouraa12-design/Qabs-123
Target runtime: one Cloudflare project for the QABS application.
Preview hostname: preview.qabs1.store

## Safety rules
- Keep this repository private.
- GitHub is the source of truth for source code, configuration templates, infrastructure-as-code, database schemas, migrations, tests, and runbooks.
- Never commit API tokens, private keys, OAuth secrets, production .env files, customer records, database exports, or private R2 objects.
- Keep live Cloudflare data services and secrets in Cloudflare until a separately tested migration is approved.
- Do not delete Workers, Pages projects, D1 databases, KV namespaces, R2 buckets, routes, domains, or DNS records during source capture.
- No production deployment or DNS changes as part of this migration.
- Preserve rollback capability and document each resource's consumers before consolidation.

## Initial Cloudflare inventory (read-only observation)
Pages projects observed:
- qabs-phase1-preview (connected to Qabs-123; automatic production deployment reported disabled)
- Additional Pages projects were observed in the account; their exact current list must be re-read before consolidation.

Workers observed in the prior read-only inventory:
- lingering-disk-d349
- qabs-123-preview-c31cc600
- qabs-auth-staging-20261115
- qabs-commerce-reference-preview
- qabs-commerce-tenant-isolation-preview-20261107
- qabs-company-formation-page
- qabs-digital-portal-staging
- qabs-engineering-isolated-preview
- qabs-forms
- qabs-isolated-staging-worker-staging
- qabs-nine-portals-preview
- qabs-partnerships-preview-20261113
- qabs-portal-home-20261111
- qabs-preview-router-backup-20261115
- qabs-recovered-commerce-staging-20261110
- qabs-recovered-dashboard-staging-20261110
- qabs-recovered-formation-staging-20261110
- qabs-reference-public
- qabs-services-preview
- qabs-stores
- qabs-stores-acceptance-preview
- qabs-unified-workspace-staging
- qabs-unified-workspace-staging-v2

## Known dependencies to preserve
- qabs-digital-portal-staging binds COMMERCE to qabs-stores and FORMATION to qabs-company-formation-page; it uses D1 and R2.
- qabs-stores binds FORMATION to qabs-company-formation-page and STUDIO to qabs-digital-portal-staging; it uses D1 and R2.
- qabs-auth-staging-20261115 uses a D1 database.
- qabs-forms uses qabs-forms-db.
- qabs-isolated-staging-worker-staging uses D1 and R2.
- qabs-unified-workspace-staging and its v2 variant bind to qabs-stores-acceptance-preview.
- preview.qabs1.store was previously associated with qabs-123-preview-c31cc600; verify current routing before any change.
- portal.qabs1.store was previously associated with qabs-stores; do not repoint without an approved cutover plan.

## Migration checklist
- [ ] Re-read current Pages, Workers, D1, KV, R2, routes, custom domains, bindings, and deployment settings.
- [ ] Capture each Worker source and non-secret settings into versioned folders.
- [ ] Replace all secret values with documented variable names; keep actual values in Cloudflare secrets.
- [ ] Capture Pages build settings and Git integration without copying credentials.
- [ ] Move D1 schemas and migrations; do not export live customer data into Git.
- [ ] Document KV/R2 schemas, bindings, retention, and consumers; keep live data in Cloudflare.
- [ ] Add tests and deployment/runbook automation for the single target application.
- [ ] Validate builds and isolated preview before any routing cutover.
- [ ] Obtain approval before retiring any legacy runtime resource.

## Important distinction
A single Cloudflare Pages application does not automatically replace every Worker, D1, KV, or R2 dependency. Consolidate application code where feasible, but retain required runtime services until their responsibilities have been safely absorbed and tested.
