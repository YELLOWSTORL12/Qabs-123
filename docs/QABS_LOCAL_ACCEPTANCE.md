# Local QABS integration acceptance — incomplete

These results cover synthetic local tests only, not the deployed environment. The conditional authorization to push or deploy is not effective until all acceptance gates pass.

- Branch: `integration/qabs-unified-20261126`; #167, #152, #165, #166, #161, #164 (ancestor), #157 and #160 are integrated locally.
- Browser harness: `QABS_LOCAL_TEST_PACKAGE_ROOT=/path/to/localtools node scripts/local-workerd-browser.mjs`. It uses ephemeral local D1 and R2, a disabled outbound Worker, and browser-origin restrictions. Its compatibility date is `2026-08-06`, the latest supported by the installed workerd; staging declares a later date. The harness intentionally exits nonzero when its resource-separation check fails. It does not claim exhaustive coverage of routes, permissions, or side effects.
- Role migration harness: `QABS_LOCAL_TEST_PACKAGE_ROOT=/path/to/localtools node scripts/local-d1-role-migration.mjs`. It runs synthetic local D1 only. Migration statements were applied together in one atomic D1 batch, preserving an existing grant, accepting the additional roles and rejecting an unknown role. Do not execute migration statements separately or apply them remotely without backup and a reviewed migration plan.

## Demonstrated locally

- Signup, login and logout; HttpOnly session and CSRF cookies; draft store creation; clean `/workspace/stores`, legacy hash cleanup and hard reload of a nested workspace path.
- Same-tenant account isolation for store list, detail, configuration, product reads and mutations; separate per-store product-creation idempotency responses and successful same-store replay.
- Service-request replay and retrieval; a synthetic formation submission through the UI; R2 upload and owner download, and 403 for a different owner in the same tenant.
- Customer denied global admin endpoints; explicit admin and staff grants allowed; partner, store_owner and store_staff denied those endpoints. A store owner can grant or revoke an eligible store_staff member access to that store with an audit record. The synthetic test confirms access stops on store-grant or role revocation. A super_admin can create an audited staff grant. These checks do not establish exhaustive authorization across every route.

## Blocking failures and unverified requirements

1. Authentication and stores share one `DB` binding. The Worker guard and manifests still reference the isolated 20261110 D1 and artifacts bucket. The phase-2 migration uses different tables (`users`, `sessions`) from the integrated Worker (`staging_users`, `staging_sessions`); changing bindings alone would not unify the schemas. Design and locally test schema migration and separation of service D1, store D1, document R2 and store-image R2 before deployment. Do not copy or mutate remote data without backup.
2. New stores receive an explicit owner grant. Existing stores without grants fail closed; reviewed migration execution is not implemented. A local-only dry-run validator rejects missing/unreviewed mappings, cross-tenant owners, and ineligible staff; it does not infer ownership, connect to a database, or perform a migration. Scoped owner-managed staff grants are implemented locally, but require broader security and migration review. The product idempotency key is now scoped to store: a reviewed transition for existing keys is required to avoid duplicate retry effects on existing data.
3. Only the isolated commerce document path was demonstrated with tenant plus owner checks. Recovered document/file implementations require review and must not be treated as verified.
4. Seven role names were exercised, but role coverage is not exhaustive and the old role-grants table needs a carefully executed migration before it can accept new roles. Global admin visibility and store-staff authorization across every store route remain unverified.
5. Browser checks do not establish exact visual parity. Local outbound networking is blocked; that does not prove that the remote Worker's recovered services, Resend, Cron or payment paths are disabled. Validate them before any deployment.
6. Zapier GitHub connections and old triggers have not been changed or verified.

No push, remote resource mutation, worker backup, or deployment was performed. The remote branch remains behind the local integration work. All seven acceptance gates have not passed; do not deploy.
