# Portal restoration investigation — 2026-12-10

Status: **not restored or deployed**. No production routing, bindings, accounts, or databases were changed during this investigation. This is not a release approval.

## Candidate

Historical `qabs-digital-portal-staging` version `9948ed16-cde4-47cf-bd1e-fe48f350d01c` was deployed at 100% on 2026-11-22. Its metadata indicates it used the existing `qabs-digital-portal-staging-db`, the production portal origin, `/studio` base path, and existing service/secret bindings. Its preview returned HTML for `/workspace/login`, JavaScript for `/workspace/app.js`, CSS for `/workspace/app.css`, and JSON 401 for unauthenticated `/workspace/api/me`. These checks do not prove that any real account can log in or access a store.

The worker is called by the current portal gateway, `qabs-stores`, and `qabs-unified-workspace-staging-v2`; a rollback affects all three consumers.

## Discovered JavaScript regression

The candidate's served app JavaScript fails parsing with `Unexpected token` on line 232. In the generated `R` catalog array, the object immediately before `{root:"banking",key:"accounts"...}` is missing its closing brace, while the object immediately before `{root:"integrations",key:"requirements"...}` has an extra closing brace. The exact local experiment changed:

```diff
-checks_en:["Define matching fields","Define discrepancy handling","Approve invoice format"],{root:"banking"
+checks_en:["Define matching fields","Define discrepancy handling","Approve invoice format"]},{root:"banking"
```

```diff
-"Never request card details or passwords inside Qabs"]}},{root:"integrations"
+"Never request card details or passwords inside Qabs"]},{root:"integrations"
```

This was applied only to a locally saved browser response, not to deployed source. After the two local substitutions, Acorn parsed the file. A browser test fulfilled the script request from that local file, displayed the email/password login form, produced no page errors, and received the expected unauthenticated 401 from `/studio/api/me`. It did not submit credentials, verify session creation, exercise authenticated functionality, or test the production gateway chain. This is a targeted diagnosis, not a safe production patch.

## Blocking release gates

- The candidate enables public registration and Google login. Its `/workspace/health` reports `productionReady: false`; the registration, verification, email delivery, recovery, provider origin, and security flows are not established by the checks above. Do not expose public registration before end-to-end validation.
- Find and review the exact source matching this historical version, repair it there, and prove the gateway's rewriting and JavaScript additions preserve syntax. Do not merely deploy the broken version or promote the disconnected demo gateway version.
- Test a candidate end-to-end in an isolated environment with an isolated D1 and mail provider, then separately assess the existing database compatibility and the three Worker consumers. Verify login, logout, session handling, store links, permissions and tenant isolation, without using production data or applying remote migrations.
- Prepare an agreed deployment/rollback plan and confirm the user's no-database-migration and no-premature-routing constraints. No readiness claim follows from this investigation.
