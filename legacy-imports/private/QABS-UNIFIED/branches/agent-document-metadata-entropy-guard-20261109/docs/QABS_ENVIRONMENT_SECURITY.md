# QABS environment security

Status: **REQUIRED BEFORE RELEASE**

## Rules

- Production secrets must never be copied to local or staging.
- Staging must use separate D1, R2, KV, email, payment, and identity resources.
- Test data must be synthetic.
- Production routes and bindings must not be modified during development tests.
- Payment integrations must remain sandbox-only until separately approved.
- All deployment changes require a reviewable commit and rollback plan.

## Current blocker

The existing Worker binding metadata contains a staging-to-production-labelled service relationship. Treat the boundary as unsafe until proven otherwise.

## Required controls

- Environment-specific configuration validation.
- CI check rejecting production resource identifiers in preview configuration.
- Secret name and value policy checks.
- Deployment approval gates.
- Audit log retention and alerting.
