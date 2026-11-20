# Account migration preflight — 2026-11-20

Scope: read-only Cloudflare D1 table inventory and aggregate identity comparison. No account, password hash, session, secret, message, or customer row is included in this report. This is not a migration or a release approval.

## Findings

- Preview Studio uses the acceptance-preview account database. Its configuration reports registration, email verification and password recovery disabled. Do not present preview authentication as ready.
- Eleven D1 databases contain one of `users`, `staging_users` or `qs_users`; database names alone do not establish whether their records are real, synthetic, current, duplicated or safe to move.
- `users` tables for the portal, services preview and acceptance preview have the same eight column names/types in a `PRAGMA table_info` check. This does not establish compatible password hashing, authorization, constraints, related schemas, or data provenance. `qs_users` in the stores database has a different shape and does not contain password fields.
- In the four-database comparison, portal has 25 user rows, services preview 47, stores 7, and acceptance preview 13. These are records, not a count of verified unique customers.
- Comparing normalized email values transiently with an ephemeral HMAC key, portal and stores share 3 emails with different user IDs. Portal, services preview, and stores had no shared normalized emails with the acceptance-preview set in this inspection. No raw emails or IDs were returned from the comparison. Other databases and duplicates within other source pairs require review.
- Cloudflare returned current time-travel bookmarks for portal, stores, services preview and acceptance preview. A bookmark alone is not a verified independent backup, and no restore drill has been performed.
- Acceptance-preview Worker settings did not list `RESEND_API_KEY` or `MAIL_FROM` bindings. Its captured source requires these as well as feature switches for email authentication and password recovery. The sender domain was observed verified for sending in the connected mail provider, but actual delivery has not been tested.

## Mandatory gates before any account transfer

1. Identify authoritative real accounts versus test accounts across all source databases. Compare all sources and map identity, roles, tenant memberships, store ownership and related records; resolve email/ID conflicts without overwriting existing accounts.
2. Verify isolated test infrastructure and privacy controls. Do not copy real customer data to a publicly accessible test environment or store account rows, hashes, secrets or backups in Git.
3. Create protected backups with defined retention and perform a non-destructive restore test to a separate isolated database. Time-travel availability is not a completed restore test.
4. Review both password implementations and email-verified state, schema constraints and foreign-key mapping; require safe password reset if compatibility cannot be established. Do not copy live sessions, one-time tokens, or stale auth challenges.
5. Configure a scoped mail credential securely, a verified sender, origin, callback and feature switches only in isolated staging; verify no messages go to customers during tests. Confirm the end-to-end registration, email verification, login, logout, recovery, role/tenant isolation, collision handling and rollback with synthetic accounts.
6. Preserve source services and data. Only propose a cutover after tests, a restore drill, and explicit authorization for any production change. No DNS, payment, Shopify, or source-resource deletion is included.
