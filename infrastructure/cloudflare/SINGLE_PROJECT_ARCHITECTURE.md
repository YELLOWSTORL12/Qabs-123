# QABS single-Cloudflare-project architecture

## Decision (updated after runtime-trigger inventory)
Use **one Cloudflare Worker with Workers Static Assets** as the final single QABS deployment target, connected to the private canonical GitHub repository `velouraa12-design/Qabs-123`.

Reason: the live account has scheduled jobs on `qabs-forms` (`*/5 * * * *`) and `qabs-stores` (`* * * * *`, `17 3 * * *`). Cloudflare Cron Triggers are supported on Workers, while the Pages-to-Workers migration capability matrix lists Cron Triggers as unavailable on Pages. A single Pages project would therefore require a separate scheduled Worker and violate the strict one-project requirement. A Worker with Static Assets can serve the built frontend and expose HTTP routes plus `scheduled()` handlers from one deployment.

Keep `qabs-phase1-preview` Pages as a temporary reference/build source until the Worker replacement is fully tested. This decision changes no live Cloudflare resource. It is **not** permission to delete existing Workers or storage resources.

## What belongs in GitHub
- Frontend application and Pages Functions source.
- Worker source that is still required as a separately deployed service.
- Wrangler configuration templates and non-secret resource identifiers.
- D1 schema and versioned SQL migrations (not live customer data or database dumps).
- Tests, CI workflows, deployment scripts, architecture and operational runbooks.
- Environment-variable names and binding names, never secret values.

## What remains in Cloudflare
- Secret values and credentials.
- Live D1 databases and their customer/business data.
- KV namespace contents and R2 object contents.
- Any runtime service that has not yet been safely ported and tested.
- Domain and routing configuration until a controlled preview cutover is approved.

## Pages versus Workers Static Assets
Pages Functions can bind to D1, KV, R2, and other platform resources and remain a useful temporary preview/build source. However, the current QABS runtime requires Cron Triggers, which Pages does not support directly.

Workers Static Assets provides a single Worker deployment that can serve the Vite `dist/` output and run the backend HTTP router and scheduled handlers. The target Wrangler configuration should own the asset directory, compatibility date, Cron schedules, D1/KV/R2 bindings, and secret variable names. Secret values must remain in Cloudflare and must never be written to GitHub.

Official references:
- Cloudflare Pages Functions bindings: https://developers.cloudflare.com/pages/functions/bindings/
- Cloudflare Workers Cron Triggers: https://developers.cloudflare.com/workers/configuration/cron-triggers/
- Cloudflare Pages-to-Workers capability comparison: https://developers.cloudflare.com/workers/static-assets/migration-guides/migrate-from-pages/

## Migration sequence
1. Inventory all Pages projects, Workers, routes, custom domains, service bindings, D1, KV, R2, and secrets.
2. Export source code and safe configuration templates. Exclude secrets, access logs, audit/history files, backups with unknown contents, and customer data.
3. Put each component in a clearly named path under `infrastructure/cloudflare/` or its application package. Record the original script name and deployment target.
4. Review source for embedded credentials and sensitive data before committing.
5. Port compatible HTTP endpoints into Pages Functions where architecture and runtime support permit.
6. Keep essential Workers as separate services temporarily and connect them through service bindings where required. A single Pages project can call bound Workers.
7. Bind existing data stores to the Pages project using explicit environment-specific bindings; do not recreate or migrate live data as part of source capture.
8. Run build, unit, integration, tenant-isolation, auth, form, and preview smoke tests.
9. Cut over only the preview hostname after backup, route/binding verification, and rollback preparation.
10. Retire old Pages projects or Workers only after proving no active consumer, route, binding, scheduled trigger, or data dependency remains and receiving explicit approval.

## Current known dependencies to preserve
- `qabs-digital-portal-staging` has COMMERCE and FORMATION service bindings and D1/R2 resources.
- `qabs-stores` has FORMATION and STUDIO service bindings and D1/R2 resources.
- `qabs-auth-staging-20261115` has a D1 dependency.
- `qabs-forms` has a D1 dependency.
- `qabs-isolated-staging-worker-staging` has D1 and R2 dependencies.
- `qabs-unified-workspace-staging` and `qabs-unified-workspace-staging-v2` bind to `qabs-stores-acceptance-preview`.
- Previously observed custom domains included `preview.qabs1.store` and `portal.qabs1.store`; re-verify live routing before any change.

## Non-negotiable safety
- No production deployment, DNS/MX changes, payment/checkout changes, purchases, or deletion in this migration.
- Do not commit API tokens, OAuth secrets, private keys, `.env` files, customer records, database exports, access histories, or uninspected ZIP backups.
- Preserve original Cloudflare resources until a tested migration and rollback plan are approved.
- Treat an inventory or source export as incomplete until all pagination and resource categories have been checked.

## Official references
- Cloudflare Pages bindings: https://developers.cloudflare.com/pages/functions/bindings/
- Cloudflare Pages Wrangler configuration: https://developers.cloudflare.com/pages/functions/wrangler-configuration/
