# Authentication and login delivery readiness findings

Observed 2026-12-10. This is a read-only inspection, not a production readiness approval. Counts are point-in-time aggregates and must be rechecked before any rollout.

## Login delivery

- `https://portal.qabs1.store/login` returns an HTML document, but its referenced `/assets/index-D5fpPKVu.js` and `/assets/index-DaqNTn46.css` returned HTTP 200 with `text/html`, not JavaScript and CSS. The browser cannot run the intended bundle.
- `/workspace/api/health` returned HTTP 200 with HTML, and `/api/auth/session` returned HTTP 500 with HTML. Serving asset files alone therefore does not prove sign-in works.
- A previously created, non-deployed gateway version could serve the assets, but displayed demo content and still did not have a working auth backend. **Do not promote it as a production fix.** Identify a complete matched UI/API release and test end-to-end.
- `scripts/check-login-delivery.mjs` is an opt-in, read-only delivery check. It does not send credentials and never logs page bodies. It is a smoke check, not a security or end-to-end test.

## Existing databases are not interchangeable

The historical `qabs-digital-portal-staging` backend was bound to `qabs-digital-portal-staging-db`. This staging database has `users.password_hash`, `salt`, `iterations`, `role`, and integer `email_verified`; its sessions table uses `hash`, `csrf`, and integer `expires_at`. The new template expects a different users/roles/sessions schema, including `email_verified_at`, `user_roles`, `token_hash`, `csrf_token`, and text `expires_at`. Do not bind the template to this database or apply the template migrations to it.

An aggregate-only read of the staging users table showed one verified `admin`, seven verified `client`, and 17 unverified `client` records. These are staging records, not proof about all production accounts or their current usage. A separate `qabs-stores-db` contained seven `qs_users` rows and has a different user schema. No account rows, emails, credentials, tables, routes or bindings were modified by this inspection.

## Rollout gates

1. Identify the authoritative identity service and all consumers; document the mapping of `client`, `admin`, owner, staff, merchant and other roles before changing UI or server privileges. In particular, `admin` must not silently become `super_admin` without an approved policy.
2. For existing identities, design and review an account-compatible verification, password and session transition. Never assume all legacy records are verified, change their records in place, or apply remote migrations as part of a preview test.
3. Reproduce the complete UI and API on an isolated environment and database, with actual mail delivery and security/race tests. Follow the no-remote-migrations constraint unless the user explicitly changes it.
4. Run the complete lint, test and production build, test current store/workspace integrations and user isolation, and agree on a monitored deployment/rollback plan. Local mocked tests do not replace these checks.
