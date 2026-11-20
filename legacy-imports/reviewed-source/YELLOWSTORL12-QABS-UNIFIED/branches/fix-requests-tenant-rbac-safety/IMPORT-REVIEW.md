# Tenant RBAC hardening — review-only archive

Source: `YELLOWSTORL12/QABS-UNIFIED`, branch `fix/requests-tenant-rbac-safety`.
Comparison: 44 commits ahead of `integration/worker-foundation-on-latest`, 0 behind; seven changed files.

This import preserves only the Worker API entry point and its synthetic request tests. The branch's UI files were deliberately excluded: PortalView.tsx contains hard-coded seeded customer/staff bearer tokens and must not be copied into active code. The source branch's Worker API has no matching embedded seed-token strings or live API key patterns in the reviewed file.

## Improvements visible in source
- Derives the user from a hashed HttpOnly session cookie.
- Derives the active tenant from server-side memberships; rejects ambiguous multiple active tenants.
- Restricts cross-tenant request listing to active `admin` and `super_admin` platform assignments; support/compliance/staff remain tenant-scoped.
- Rejects unsupported request fields and caps request payload size.
- Includes synthetic tests for missing sessions and cross-tenant isolation.

## Known limitations / do not deploy
- The admin path can read all service requests and has no assignment filter or demonstrated audit trail.
- Request creation does not show an idempotency key or compare-and-swap transition protection.
- Tests use Node `node:sqlite` and require Node 22+; they were not run in this import.
- Tests expect migrations 0001–0006, which are archived separately in PR #73; this PR does not copy or apply them.
- This snapshot is not connected to Qabs-123 runtime and is not proof of production security.

No secrets, customer rows, dependencies, migration execution, Cloudflare resources, DNS, Shopify, payment, email or production settings were changed. Source repository remains unchanged.
