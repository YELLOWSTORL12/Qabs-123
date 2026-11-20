# QABS Source Archive Restoration and Engineering Audit — 2026-11-07

## Executive result

The 30-part source archive was restored successfully and its exact SHA-256 matched the checksum embedded in `restore.py`. GitHub Actions independently completed restoration, inventory, and credential-pattern screening successfully. The verified artifact was downloaded and inspected locally.

This establishes a reproducible source snapshot. It does not establish that the whole product is production-ready or safe to deploy.

## Provenance and archive verification

- Repository: `velouraa12-design/qabs-unified-dashboard-template`
- Source branch: `main`
- Source commit: `eaca3945d45695efe5cf00d7dc19ea3b1de5f3d7`
- All 30 archive parts were retrieved in order.
- Reassembled ZIP size: 1,213,427 bytes.
- Expected and observed SHA-256:
  `32cff0259acdd30ede5c8ce4f4d916e9c3e3fe924c3d20cc4f2c1885510bd79d`
- ZIP integrity test: passed.
- Restored package: 89 ZIP entries, 84 files in the extracted source tree, 2,698,244 bytes.
- GitHub Actions run: `42309423354`, conclusion `success`.
- Verified artifact ID: `13548216171`.

The restored source contains separate `dashboard/`, `commerce/`, and `formation/` services. The README explicitly states these are separate Workers, not one merged runtime. The package includes schema snapshots, not a migration history.

## Local source checks

Executed against the restored source tree:

- Local restored-source run: `node scripts/check.mjs` — **78 JavaScript files passed syntax validation**.
- Latest branch CI run `42310130498`: **79 JavaScript files passed syntax validation** after copying the test harness into the restored tree, and **8/8 critical-logic tests passed**.
- Relative import scan: **0 missing local imports** across 78 `.mjs` files.
- `dashboard/schema.snapshot.sql`: 45 tables; SQLite `integrity_check=ok`; 0 foreign-key violations.
- `commerce/schema.snapshot.sql`: 58 tables; SQLite `integrity_check=ok`; 0 foreign-key violations.
- Credential-pattern scan: no matches for private-key headers, Stripe live-key signatures, Stripe webhook signatures, AWS access-key signatures, Slack token signatures, or GitHub token signatures.
- Live D1 schema fingerprint comparison: **exact SHA-256 matches** between the restored snapshots and the live production D1 `sqlite_master` definitions, including tables, indexes, and triggers:
  - Dashboard: 96 schema objects, `5160ccc100b89ac5f22baadf937f4b103ab836bef8943ce19a0b9df284c12acd`.
  - Commerce: 112 schema objects, `1e07c734be6c601d6b119c09865d6ea195bf9fd7bfee6a121178aa53c8aa86d2`.
  - This was a read-only comparison; no application rows were queried.

These checks are bounded. The credential scan is not a comprehensive secret scanner; syntax checks are not behavioral tests; local SQLite checks apply to the snapshots, not the live D1 databases.

## Important product and payment findings

### Existing live configuration flags

A read-only query against the production `qabs-stores-db` system-configuration rows returned:

- `qs_platform_billing_config.enabled = 1`
- `qs_shopify_integration.enabled = 1`
- `basic`: approved, monthly, 1,900 cents, 25-product limit.
- `growth`: approved, monthly, 3,900 cents, 100-product limit.

No configuration was changed. No invoice, draft order, checkout, payment, webhook, or Shopify mutation was initiated.

The source shows that invoice creation is a separate action requiring owner confirmation and an enabled integration; the platform billing start route also checks provider readiness. The enabled flags alone do **not** prove that the external Shopify credentials, scopes, webhooks, or checkout readiness are valid. Treat this as a high-priority existing production configuration requiring a deliberate owner review. Do not create a test invoice against the live shop.

### AI product gap

The restored `dashboard/ai-credits.mjs` currently implements a **10-credit free-trial wallet**, a daily request limit, and a Cloudflare Workers AI binding gate. It does not implement the previously selected commercial model of monthly subscriptions with included credits plus prepaid credit top-ups.

Generation returns `provider_not_configured` when the AI binding is absent; it charges no credit in that case. The dashboard Worker configuration lists an AI binding, but no live generation request was made in this audit. No paid AI billing, subscription, or top-up flow is certified.

### Store and service workflow

The service-portal source reports checkout and provider execution as not ready in the relevant read paths. New service requests are stored as drafts with `payment_status='unpaid'`; these are not evidence of successful payment or completed fulfillment.

## Remaining blockers

1. Reconcile the restored source against all current Worker module hashes and the full deployment inventory.
2. Review production Shopify integration flags and verify readiness through a strictly read-only process; do not create draft orders or invoices.
3. Build an isolated test environment with separate D1 and R2 resources, no production service bindings, no production secrets, and no live custom-domain routes.
4. Review OAuth, email, AI, Shopify, Stripe, and external-service code paths; stub or disable outbound effects in tests.
5. Add behavioral tests for tenant ownership, session/MFA/CSRF, store/product boundaries, and service request lifecycle.
6. Run browser E2E tests with a supported Node version and Playwright.
7. Compare schema snapshots to live D1 definitions and build explicit forward migrations only for new empty preview databases.
8. Do not publish, merge customer data, change DNS, modify checkout/payment configuration, or deploy until the relevant separate approval and acceptance evidence exist.

## Safety record

This audit did not modify Cloudflare Workers, D1, R2, KV, Pages, DNS, Shopify themes, checkout, payment configuration, customer data, or secret values. The only repository changes for this audit are on the isolated `audit/archive-recovery` branch and are proposed for review in a draft PR.
