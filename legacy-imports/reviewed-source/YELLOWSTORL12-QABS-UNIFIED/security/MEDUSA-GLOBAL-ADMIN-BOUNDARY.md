# Medusa catalog boundary — isolated local experiment

**Decision: BLOCKED for merchant use and production.**

## Observation
On local disposable Medusa 2.22.4 and PostgreSQL with synthetic records, two globally privileged admins each created one draft product. Both admin identities saw both products; an arbitrary `x-tenant-id` did not scope `/admin/products`. Missing and invalid bearer tokens were rejected. The global result is normal for global admins; it is not proof of a Medusa defect or of a QABS production leak. The two accounts are *not* equivalent to merchants and carry the same global role.

The follow-up recorded 16/16 checks as expected locally; three PASS entries intentionally demonstrate broad access, not tenant protection. Unit tests passed 7/7 with mocks; one test verifies an intentionally disabled tenant-facing stub rejects two synthetic tenant labels and three role labels without contacting Medusa. This is not a real authorization implementation or a two-merchant end-to-end test. Separate CI results must be checked on this exact branch.

## Safe handling
- Keep the QABS tenant-facing integration disabled. The admin-token fixture is loopback-only, synthetic and must not be wired into a real merchant application.
- Design a trusted tenant identity and least-privilege authorization boundary before any integration. Prove correct scoping independently for reads and writes, direct SQL, products, inventory, orders, customers, files, background tasks and pooled connections.
- Test real separate merchant identities and distinct server-side roles using synthetic data in an actually isolated environment; verify revocation and negative/positive cases. Never trust a tenant header from the browser.
- Compare Medusa and Vendure fairly; do not adopt either engine until isolation, licensing, dependency security, cost, recovery and independent review gates are met.
- Prior source, Shopify connection, enforceable branch protection and independent reviewer remain outstanding. No production/cloud/DNS/payment/Shopify changes.
