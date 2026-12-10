# Verified-session change: rollout gate

This branch is an incomplete, non-production change. Do not merge or deploy it until the account and routing compatibility checks below are complete.

- This change rejects sign-in and sessions for active users with no `email_verified_at`. Before rollout, inspect the correct target's schema and aggregate counts without modifying it, and establish a secure, approved verification and recovery path for existing accounts. Never mark historical accounts verified without evidence.
- The current template keeps public registration and password recovery disabled. Implement and test verification and recovery, including pre-account takeover prevention, single-use and expiry, session revocation, uniform responses during email failures, and real delivery before enabling them.
- `/studio/api/auth/me` is an additive alias; `/studio/api/me` remains supported. Confirm frontend and gateway contracts before switching clients.
- Reconcile backend and frontend roles without privilege escalation, and verify all server-side permissions and store isolation. Do not map admin to super admin without an approved policy.
- Run the complete lint, build and test suite, then end-to-end tests against an isolated Cloudflare D1 and a controlled mail provider. Local tests use mock database adapters, not Cloudflare D1.
- Identify the correct production worker, assets, bindings, domains, consumers, and rollback procedure. Validate them in isolated staging before changing any production route or deployment.
