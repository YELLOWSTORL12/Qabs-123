# QABS remaining work — prioritized, not exhaustive

## Release blockers
- Classify the actual data and deployment boundaries of `qabs-digital-portal-staging`; understand its latest rollback and resolve preview /health 503 without concealing the mismatch.
- Review PRs #182, #203 and #205, their dependencies and differences; avoid duplicate or conflicting merges. Run D1-compatible concurrency, tenant and role tests before integration.
- Deploy a tested candidate to a demonstrably isolated preview; verify actual login/logout, session and CSRF behavior and confirm unauthenticated denial.
- Complete and test email verification/recovery safely before enabling public registration or recovery. No live email without separate approval.
- Verify server-backed requests and store lifecycle, ownership, data persistence, negative authorization and recovery paths with synthetic data.
- Establish release scope and disable unimplemented UI; verify mobile, Arabic RTL and English LTR, and test all critical routes and failure handling.
- Run full CI, integration and browser acceptance and conduct security review. Prepare rollback and obtain final production approval only after gates pass.

## Deferred until approved and verified
Payment sandbox and webhooks, Shopify integration, live payment configuration, migrations and consolidation, documents, additional services and automations. No data deletion or DNS changes.
