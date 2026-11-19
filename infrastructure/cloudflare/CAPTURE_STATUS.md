# Cloudflare Source Capture Status — 2026-11-20

This document reflects the latest read-only Cloudflare inventory and the source/configuration capture committed to the private migration branch. No Cloudflare runtime resources were changed.

## Worker source capture
- Cloudflare Worker scripts inventoried: **23**.
- Workers with retrievable source bundles: **22**.
- Source modules committed: **322**.
- Source bundles are preserved under `infrastructure/cloudflare/workers/<worker-name>/`.
- `lingering-disk-d349` returned a zero-byte script body, so no source could be captured.
- Four files initially flagged by a conservative scan were reviewed. The match was a password-settings route/field-name pattern, not a credential value; all four modules were captured after a second high-confidence scan found no private-key, token-prefix, bearer-token, hard-coded credential assignment, or credential-URL match.
- The scan checks common key/token patterns only. It is not a guarantee that all sensitive data is absent; run GitHub secret scanning and manual review.
- Raw snapshots include preview, recovered, acceptance, and historical variants. They are not yet reconciled into a single deployable application.

## Worker settings and Pages inventory
- Sanitized compatibility dates, binding names/types, service bindings, D1 IDs, R2 bucket names, and non-secret configuration metadata are captured under `infrastructure/cloudflare/inventory/`.
- Pages projects inventoried: **5**. Only `qabs-phase1-preview` is explicitly connected to `velouraa12-design/Qabs-123`; it uses `npm run build`, output `dist`, and production deployments are disabled.
- The other four Pages projects remain in Cloudflare and must be reviewed for active traffic, source and custom-domain dependencies before retirement.
- Current custom domains and eight Worker routes are recorded in `inventory/domains-routes.json`.
- `preview.qabs1.store` currently points to Worker `qabs-123-preview-c31cc600`, not directly to the Pages project.
- `portal.qabs1.store` points to `qabs-stores`; `test.qabs1.store` points to `qabs-commerce-tenant-isolation-preview-20261107`.

## D1 schema capture
- D1 databases inventoried: **15**.
- Schema-only SQL snapshots captured: **15 of 15** under `infrastructure/cloudflare/d1/live-schema-snapshots/`.
- Snapshots include table, index, and trigger DDL returned by `sqlite_master`; no table rows or customer data were exported.
- The snapshot set is approximately 270 KB of SQL.
- `home-` returned no user schema objects. Other databases returned table/index/trigger definitions.
- The Cloudflare database-list `num_tables` metadata was misleading (zero in some cases); read-only `sqlite_master` queries showed real schemas. Do not infer a database is empty from `num_tables`.

## R2 and KV
- R2 buckets inventoried: **6**. Bucket names are recorded in `inventory/data-resources.json`; no object keys or object bodies were exported.
- KV namespaces inventoried: **3**. Names and IDs are recorded; no KV values or keyspace exports were copied.
- Live R2 and KV contents remain in Cloudflare.

## Current resource totals
| Resource | Count |
|---|---:|
| Pages projects | 5 |
| Worker scripts | 23 |
| D1 databases | 15 |
| R2 buckets | 6 |
| KV namespaces | 3 |
| Custom domains | 3 |
| Worker routes | 8 |

## Remaining work
1. Run an independent repository-wide secret scan and manually review the four recently captured settings modules.
2. Reconcile duplicate/recovered/preview versions and identify the authoritative implementation for each feature.
3. Compare the 15 live schema snapshots with existing versioned migration files; produce a canonical migration chain and test it in isolated D1.
4. Extract and review the four Pages projects not connected to the canonical GitHub repo; their Pages source endpoint did not return an export in the prior inspection.
5. Port compatible HTTP endpoints into the single Pages Functions app; retain required Workers temporarily through explicit service bindings until tests prove they can be retired.
6. Add build, unit, integration, auth, forms, tenant-isolation, and preview smoke tests for the unified application.
7. Validate the preview hostname cutover and rollback plan before changing any route or custom domain.
8. Retire old Pages projects/Workers only after dependency and data checks, rollback readiness, and explicit approval.

## Safety and deployment state
- No Cloudflare Workers, Pages projects, D1 databases, KV namespaces, R2 buckets, routes, custom domains, DNS records, or secrets were changed or deleted.
- No production deployment or routing cutover occurred.
- No customer data, live D1 rows, KV values, R2 object bodies, or secret values were copied.
- Preserve every existing runtime resource until its source, consumers, bindings, scheduled triggers, data-retention requirements, replacement, acceptance tests, and rollback are verified.


## Pages deployment history and schedules
- Sanitized project/deployment metadata for the five Pages projects (latest five deployments per project) is captured in `inventory/pages-deployments.json`. The four Pages projects not connected to the canonical repository have deployment metadata but no source repository configured in the inspected project details; their deployed source files still need separate recovery or reconstruction.
- Worker Cron schedules are captured in `inventory/worker-schedules.json`.
- `qabs-forms`: `*/5 * * * *` (notification outbox retry/cleanup).
- `qabs-stores`: `* * * * *` (alert dispatch) and `17 3 * * *` UTC (daily operations, cleanup, and subscription-expiry notices).
- Because Pages does not support Cron Triggers directly, the strict one-deployment target is now a single Worker with Workers Static Assets, not a Pages-only project. The existing Pages project remains a temporary reference until the Worker replacement passes tests. See `SINGLE_PROJECT_ARCHITECTURE.md`.


## R2, Email Routing, and DNS capture
- Sanitized settings for all six R2 buckets are stored in `inventory/r2-bucket-settings.json`: bucket metadata, lifecycle rules, custom-domain settings, and managed `r2.dev` domain status. CORS and event-notification configuration endpoints returned HTTP 404 for these buckets; this was recorded as unavailable/not configured, not silently treated as verified empty. No object keys or object bodies were listed or copied.
- Email Routing settings, 12 rules (including catch-all), two verified destination addresses, and routing DNS requirements are stored in `inventory/email-routing-and-dns.json`.
- The same file includes 28 DNS record metadata entries. TXT record values (SPF/DKIM/DMARC/verification) are redacted; MX/CNAME/A/AAAA routing targets are recorded for reference.
- No email routing, MX, DNS, or domain settings were modified.


## Static Pages artifact recovery
- Exact deployed HTML/JS/CSS artifacts for `qabs-workspace-reference-preview` and `qabs-123-demo` are archived under `pages-recovery/` (four assets plus their HTML files).
- The latest `qabs-cloudflare-api` deployment served HTML successfully; one JWT-like `meta` query parameter was redacted before archiving the HTML. The project subdomain itself returned 404.
- `qabs-services-complete` project and latest deployment URLs both returned HTTP 404 despite the API listing a successful deployment stage; no assets were recovered.
- These are deployed build artifacts, not original source repositories or source maps. The four Pages projects not connected to GitHub still require source recovery/reconstruction; no claim of full source recovery is made.
