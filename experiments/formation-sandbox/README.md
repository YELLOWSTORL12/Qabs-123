# QABS standalone company formation sandbox

Live sandbox: https://qabs-formation-sandbox-20261211.httpsstagingqabs1store.workers.dev

- Independent Cloudflare Worker: `qabs-formation-sandbox-20261211`.
- Independent EU D1 database: `qabs-formation-sandbox-20261211` (replication disabled).
- Seven separate request forms: formation, EIN, registered agent, US LLC, compliance, annual report, company renewal.
- Public request intake and reference + email status lookup.
- Contact email is stored only as a SHA-256 hash; submitted service fields are stored as test request payloads.
- No payment, government filing, legal/tax advice, document upload, or admin execution.
- Test data only. Never submit identity/tax numbers, financial details, or sensitive documents.
- Production portal routes, QABS customer databases, existing formation Worker and portal code are not changed.

## Deployment

Run from this directory with Wrangler. The D1 binding is named `DB`. The initial schema is `0001_schema.sql`.

## Verification status

- Page response: HTTP 200.
- Health endpoint: HTTP 200, `environment=sandbox`, `payments=false`.
- D1 schema exists and has one isolated table.
- Synthetic request submission and status lookup still require an end-to-end browser verification before treating the workflow as fully validated.
