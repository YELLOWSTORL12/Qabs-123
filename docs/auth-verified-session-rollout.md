# Verified-session change: rollout gate

This branch is an incomplete, non-production change. Do not merge or deploy it until the account and routing compatibility checks below are complete.

- This change rejects sign-in and sessions for active users with no `email_verified_at`. Before rollout, inspect the correct target's schema and aggregate counts without modifying it, and establish a secure, approved verification and recovery path for existing accounts. Never mark historical accounts verified without evidence.
- The template now contains an experimental verification/recovery flow gated by both APP_ENV=preview and AUTH_FLOWS_ENABLED=true. Both are required; otherwise the routes remain disabled. Do not configure a production worker as preview or enable these flags in production. A local SQLite adapter and mocked mail exercise basic flows, not Cloudflare D1, actual concurrency, real delivery, or a security review.
- `/studio/api/auth/me` is an additive alias; `/studio/api/me` remains supported. Confirm frontend and gateway contracts before switching clients.
- Reconcile backend and frontend roles without privilege escalation, and verify all server-side permissions and store isolation. Do not map admin to super admin without an approved policy.
- Run the complete lint, build and test suite, then end-to-end tests against an isolated Cloudflare D1 and a controlled mail provider. Local tests use mock database adapters, not Cloudflare D1.
- Identify the correct production worker, assets, bindings, domains, consumers, and rollback procedure. Validate them in isolated staging before changing any production route or deployment.

## Client contract gaps to resolve before integration

- Preview registration returns `verificationRequired: true`, but the AppContext pending-registration change is supplied only as `patches/auth-registration-context.patch`; it has NOT been applied to this branch because the file exceeds the connection input limit. Apply and review it before integration testing. Until then, registration UI still incorrectly expects an immediate session.
- Preview forgot-password now returns `accepted: true` for both existing and absent accounts, and reset returns `passwordChanged: true` only after success; validate the contract with the actual deployed backend before connecting it.
- Recovery UI no longer promises a fixed validity period. The preview token lifetime is 30 minutes; confirm policy and messages against the final backend.
- `applyServerUser` maps server `admin` to UI `super_admin` and all other roles to `merchant`. The UI currently defines only four role values, while the template uses a different role catalogue. Do not equate or silently elevate roles; make a reviewed authorization matrix across both systems.
- Verification UI and the gated experimental backend support two steps: verification followed by a separate password-setup email, so the pre-verification password cannot be used. The verification UI requires a deliberate click rather than consuming the token on page load; test actual email links and delivery.

## Local integration check

Run `node scripts/auth-preview-integration.mjs` on Node 22.5+ (with `--experimental-sqlite` if required). It creates an in-memory SQLite database using the two existing migration files and uses a mocked email provider; it does not access Cloudflare D1 or send mail. It is separate from the Node 20 CI test suite. Review token race conditions and timing side channels independently before any real deployment.

- The Studio client permits only its configured same-origin hosts, and currently blocks `preview.qabs1.store`; explicitly review allowed staging hostnames before any preview deployment. No host restriction was relaxed in this branch.
- Component checks in a local headless browser used mocked API/context; they are not a complete app build, typecheck or end-to-end test.

- **Integration incomplete:** Apply `patches/auth-registration-context.patch` to the branch before building or exercising registration. It has been tested only locally and is not applied to the checked-in AppContext.
