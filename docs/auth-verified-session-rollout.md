# Verified-session change: rollout gate

This branch is an incomplete, non-production change. Do not merge or deploy it until the account and routing compatibility checks below are complete.

- This change rejects sign-in and sessions for active users with no `email_verified_at`. Before rollout, inspect the correct target's schema and aggregate counts without modifying it, and establish a secure, approved verification and recovery path for existing accounts. Never mark historical accounts verified without evidence.
- The template now contains an experimental verification/recovery flow gated by both APP_ENV=preview and AUTH_FLOWS_ENABLED=true. Both are required; otherwise the routes remain disabled. Do not configure a production worker as preview or enable these flags in production. A local SQLite adapter and mocked mail exercise basic flows, not Cloudflare D1, actual concurrency, real delivery, or a security review.
- `/studio/api/auth/me` is an additive alias; `/studio/api/me` remains supported. Confirm frontend and gateway contracts before switching clients.
- Reconcile backend and frontend roles without privilege escalation, and verify all server-side permissions and store isolation. Do not map admin to super admin without an approved policy.
- Run the complete lint, build and test suite, then end-to-end tests against an isolated Cloudflare D1 and a controlled mail provider. Local tests use mock database adapters, not Cloudflare D1.
- Identify the correct production worker, assets, bindings, domains, consumers, and rollback procedure. Validate them in isolated staging before changing any production route or deployment.

## Client contract gaps to resolve before integration

- The current `AppContext.tsx` treats registration as an immediate session and then calls `/me`. Preview registration returns an accepted request pending email verification instead. Provide a verification UI and show the correct pending-account state; do not auto-sign in a pending account.
- The current UI expects `accepted: true` from forgot-password and `passwordChanged: true` from reset; the examined preview returns `ok: true` and messages instead. Agree and test one response contract before connecting them.
- `ResetPasswordView.tsx` and the recovery form describe a 15-minute link, while the examined preview creates 30-minute tokens. Align the implementation and the displayed text.
- `applyServerUser` maps server `admin` to UI `super_admin` and all other roles to `merchant`. The UI currently defines only four role values, while the template uses a different role catalogue. Do not equate or silently elevate roles; make a reviewed authorization matrix across both systems.
- `verifyEmail` exists in the client and an experimental backend handler exists behind the preview gate, but the verification UI is not wired. Registration requires an email verification link followed by a separate password-setup email, to avoid activation with a password selected before mailbox ownership was proven. The interface and messages must explicitly support that two-step sequence.

## Local integration check

Run `node scripts/auth-preview-integration.mjs` on Node 22.5+ (with `--experimental-sqlite` if required). It creates an in-memory SQLite database using the two existing migration files and uses a mocked email provider; it does not access Cloudflare D1 or send mail. It is separate from the Node 20 CI test suite. Review token race conditions and timing side channels independently before any real deployment.
