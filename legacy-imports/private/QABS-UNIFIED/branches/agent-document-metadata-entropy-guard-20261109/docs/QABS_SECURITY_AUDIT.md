# QABS security audit baseline

Status: **INCOMPLETE / NOT A RELEASE CERTIFICATION**

## Read-only evidence

- Secret binding names were inventoried without reading secret values.
- D1 schemas include authentication, sessions, MFA, files, stores, products, orders, billing, and audit-related tables.
- Cloudflare routes, DNS, SSL status, Workers, D1, R2, KV, Pages, and service bindings were inventoried.

## Not yet proven

- MFA enforcement for all privileged roles.
- RBAC correctness across every API path.
- Tenant isolation for real request paths.
- CSRF, XSS, SSRF, SQL injection, upload, and temporary-link defenses.
- Webhook signature validation and replay protection.
- Secret rotation and least-privilege integration credentials.
- Production backup and restore.
- Complete dependency and supply-chain review.

## Release blockers

- Any cross-tenant read or write.
- Any staging-to-production data path.
- Any unresolved high or critical vulnerability.
- Any payment or document path without end-to-end evidence.
- Any secret or customer data committed to GitHub.

This file records evidence gaps; it does not certify security.
