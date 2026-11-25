# Local QABS integration acceptance — incomplete

This file records synthetic local tests only. It is not deployment approval.

- Integration branch: `integration/qabs-unified-20261126`.
- #157: local merge `952f59a`; after merge, build succeeded and 164 Node tests passed.
- #160: local merge `efaa260`; after merge, build and lint succeeded and 174 Node tests passed.
- Local browser/workerd harness: `QABS_LOCAL_TEST_PACKAGE_ROOT=/path/to/localtools node scripts/local-workerd-browser.mjs`. Install `miniflare@4` and `playwright@1` into that separate directory; set `QABS_CHROMIUM` if Chromium is not at `/usr/local/bin/chromium`. The harness uses ephemeral D1/R2, a stub outbound Worker, and browser-origin restrictions. Its compatibility date is `2026-08-06`, the latest supported by the installed workerd; the staging config declares a later date. No remote service is called by the harness.
- This harness is deliberately nonzero while its acceptance checks fail. It does not claim exhaustive coverage of all document routes, permissions, service bindings, or side effects.

## Verified on the synthetic local runtime

Signup, login and logout; HttpOnly session and CSRF cookies; draft store creation; clean `/workspace/stores`, legacy hash cleanup and hard reload of a nested workspace path; cross-tenant and same-tenant account store isolation; service-request replay and read; formation submission through the UI; R2 upload and owner download; same-tenant different-owner document denial; explicit admin grant and customer denial for the two global admin endpoints.

## Blocking failures and unverified requirements

1. Store list, detail, configuration and native commerce now require explicit account-to-store access in addition to tenant scope. New stores atomically receive an owner grant. Existing stores without explicit grants fail closed; migration and store-staff administration remain unimplemented. Never infer owners or modify remote data without a reviewed backup and migration.
2. `staff`, `partner`, `store_owner` and `store_staff` are rejected by the current role-grants table. The seven-role server authorization and store-specific grants are incomplete.
3. Auth and store tables are currently in the same `DB` binding. The Worker guard and manifests still name the isolated 20261110 D1 and artifacts bucket. The phase-2 migration uses different tables (`users`, `sessions`) from the integrated Worker (`staging_users`, `staging_sessions`); changing names/bindings alone would not unify the schemas. Design and locally test the adapter/migration and separate service D1, store D1, document R2 and store-image R2 before deployment; do not copy or mutate remote data.
4. Only the isolated commerce document path was demonstrated with tenant plus owner checks. Recovered document/file implementations require separate review and must not be treated as verified.
5. Browser checks do not establish exact visual parity or all seven roles. The local harness blocks outbound networking; this is not proof of the remote Worker's or recovered services' deployment configuration. Revalidate all side effects and deployment bindings before seeking approval.
6. Zapier GitHub connections and old triggers have not been changed or verified.

No `git push` or deployment was performed after the user's prohibition. The remote branch is behind the local integration work.
