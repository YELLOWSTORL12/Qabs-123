# QABS Worker API foundation — review-only source import

- Source repository: YELLOWSTORL12/QABS-UNIFIED
- Source branch: feat/worker-service-requests-api
- Source files fetched from that branch on 2026-11-20.
- Destination: Qabs-123 under `legacy-imports/reviewed-source/`.
- Imported artifacts: Worker API entry point, request tests, README, and six proposed D1 migrations.
- Purpose: preserve source for review and future integration; this is NOT active runtime code.
- The migrations explicitly state they are proposals and have not been applied to remote D1.
- The test suite uses Node's `node:sqlite` and requires Node 22 or newer; the current destination CI runtime may be older.
- No secrets, customer rows, or live database contents were copied.
- No D1/R2, Worker, Pages, DNS, Shopify, payment, email sender, or production settings were changed.
- Security review is incomplete. In particular, service-request authorization, platform-admin visibility, tenant selection assumptions, token-consumption atomicity, and production integration require independent review.
- Do not deploy or wire this snapshot into application paths based on this archival import.

- The source README also mentions React recovery pages and a typed frontend client, but those UI files were not included in this nine-file import; those README statements are not verified by this PR.
- The worker request handler grants several platform roles unfiltered access to all service requests; role-to-permission scope needs explicit policy review before any runtime integration.
