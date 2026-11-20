# Synthetic cross-tenant collision regression

This draft extends the local-only synthetic API and PostgreSQL RLS experiment. It adds two cases in opposite directions. When tenants own products sharing the same identifier, one tenant updates and deletes its own record, including a forged tenant field in the update body; the other tenant's record must remain unchanged and accessible. No real account, production service, secret, or external database is used.

Local result on 2026-11-07: PostgreSQL 18.6, 34/34 synthetic checks passed (including the two new cases). The workflow executes the same experiment using disposable local dependencies; report its actual CI result rather than assuming it passes.

Limitations: this is a synthetic product-only API, not real QABS or Medusa tenant authorization. It does not prove isolation for orders, customers, reports, files, production authentication, cross-tenant shared connection pools, or global-admin boundaries. It does not remediate dependency advisories. Security review, enforceable branch protection, a real integration and independent acceptance remain necessary. Draft only; do not merge or deploy.
