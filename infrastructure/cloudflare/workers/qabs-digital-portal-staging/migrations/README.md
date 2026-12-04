# qabs-digital-portal-staging — D1 migrations

These migrations rebuild the **authoritative schema** that the `qabs-digital-portal-staging`
Worker actually queries, so an **isolated preview/test** D1 database can be provisioned
reproducibly from Git.

## Files (apply in order)

- `0000_portal_base.sql` — the base schema: 45 tables + 27 indexes. Reconstructed **verbatim**
  from the live staging database `qabs-digital-portal-staging-db`
  (D1 uuid `cb88d911-8b7f-45d3-b361-37d88f402333`) on 2026-12-04, excluding Cloudflare-internal
  tables (`_cf_KV`, `d1_migrations`, `sqlite_sequence`) and the `store_draft_lifecycle`
  objects that `0001` owns.
- `0001_store_draft_lifecycle.sql` — the separately versioned store-draft review lifecycle
  (2 tables + 2 indexes). Together, `0000` + `0001` reproduce the full 47-table live schema.

## Safety

- Every statement is **idempotent** (`CREATE TABLE/INDEX IF NOT EXISTS`): re-applying to a
  database that already has these objects is a no-op. The migrations **never drop or rewrite**
  existing tables, columns, or data.
- Apply **only** to an isolated preview/test database. **Never** apply to production
  (`qabs-studio-production` / `3720ee86-2745-40ad-8e38-831a24c28ad4`).

## Why the base migration was missing

The live schema had been applied out-of-band; only `0001_store_draft_lifecycle.sql` was tracked
in Git (`d1_migrations` on the live DB lists just that one). Without a tracked base migration a
fresh isolated preview DB could not be rebuilt from source — which blocked a production-safe
preview. `0000_portal_base.sql` closes that gap.

## Known schema/consumer gaps (documented, not yet changed)

- **Account suspension is not modeled.** `users` has no `status` column, and the Worker's
  session-issue, email-OTP, and `user()` paths check only `email_verified` — never a suspended
  state. Enforcing suspension requires both a schema column and Worker changes; tracked as a
  separate decision.

## Local validation (2026-12-04)

- `0000` + `0001` build 47 app tables + 29 indexes in `node:sqlite`; re-apply is a clean no-op.
- All 14 auth-critical tables match the live DB **column-for-column** (PRAGMA table_info).
- PR #216 auth regression (T1–T5) passes **5/5** against this exact schema.
