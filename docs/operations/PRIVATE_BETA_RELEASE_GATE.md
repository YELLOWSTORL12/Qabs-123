# QABS Private Beta Release Gate

**Status: NOT APPROVED FOR INVITING EVALUATORS YET**  
**Access instruction:** no evaluator access, invitations, or announcement is to be initiated until the owner personally notifies the evaluators and gives a separate explicit go-ahead.  
**Target:** a limited, invitation-only evaluation with the owner and explicitly selected trusted evaluators.  
**Scope:** readiness controls and acceptance evidence only. This document does not authorize production deployment, DNS changes, payment activation, database migrations, or deletion of existing data.

## 1. Beta operating model

- Treat this as a private beta, not a public commercial launch.
- Use only named, explicitly invited evaluators. Do not publish a public launch announcement.
- Keep registration closed to unknown visitors where the deployment configuration supports it. If registration cannot be restricted safely, do not expose the portal as an evaluator environment.
- Use clearly marked synthetic test data. The owner has stated that existing sign-in accounts are test accounts and that there are no real customers; this does not prove that every database row, uploaded object, or stored record is disposable.
- Do not enter real identity documents, bank details, payment credentials, or customer information during beta.
- Keep real payments, payouts, subscriptions, domain purchases, automatic publication, and external filing disabled.

## 2. Verified implementation boundaries

The following are known from repository review and must remain visible to evaluators:

- The Studio React context currently initializes demo state from `mockData` and persists workspace state in browser local storage.
- The Studio API client exists, but the React application context has not been connected to it. A client-side demo login or role switch is not proof of server authentication.
- The Worker has server-side authentication and owner-scoped request/store-draft routes. Unauthenticated GET requests to protected production-limited routes previously returned `authentication_required`; this alone does not prove authenticated end-to-end behavior.
- Creating a store from the current Studio modal is a local demo draft, not a provisioned, isolated commerce store.
- The portal config previously reported payments disabled. Do not interpret this as proof that every external payment provider is disabled outside the inspected portal configuration.
- The Worker and database are separate from the frontend demo state. Do not imply that browser local storage is a secure multi-tenant backend.

## 3. Release blockers

### A. Authentication and invitation control — BLOCKER
- Connect the production-facing UI login, registration, logout, and recovery flows to the real Worker authentication API.
- Remove or hard-disable client-only role switching and demo identity selection in any evaluator-facing build.
- Define a safe invitation-only evaluator process. Verify registration policy and email verification in an isolated environment before changing live flags.
- Verify session creation, logout invalidation, CSRF handling, session expiry, and recovery without exposing credentials.
- Do not test by creating accounts or writing records in the live portal.

### B. Tenant and workspace isolation — BLOCKER
- Add isolated integration tests using synthetic users A and B, separate workspaces, projects, and store drafts.
- Prove that B cannot list, read, update, download, or infer A's records by changing IDs, query parameters, or request bodies.
- Test owner, admin, editor, and viewer behavior against a documented permission matrix.
- Resolve the known mismatch where project metadata may advertise editor edit access while store-content writes require draft ownership. Do not broaden permissions until the policy is explicit and tested.

### C. File and document safety — BLOCKER
- Service-request attachments are accepted by `POST /api/services/requests/:id/files` (up to 256 KiB each and 20 per request) and stored as Base64 text in the D1 `qs_files.content` field without application-layer encryption.
- `GET /api/services/requests/:id/files/:fileId` returns the Base64 content in a JSON response. The request is access-checked first, but the response is not a separately streamed, quarantined, scanned download.
- The service attachment flow checks an allowlisted MIME value and basic PDF/PNG/JPEG signatures (plus UTF-8/control characters for text), but has no malware scanning. Signature checks do not make a file safe.
- The admin documents listing returns attachment metadata; it does not establish that the file contents have been scanned.
- Formation documents are encrypted in R2, but the reviewed flow does not establish malware scanning.
- **Required before real uploads:** define a versioned encrypted-at-rest envelope and key-rotation plan, migrate existing content with backup/verification, move uploads through quarantine and an actual malware-scanning integration, and only release clean files through authorization-checked download responses. Do not assume a scanner exists until an integration and passing test evidence are present.
- Before accepting any real documents, design and test quarantine, malware scanning, application-layer encryption for service attachments, strict download authorization, safe content disposition, retention/deletion rules, and compatibility for existing records.
- Until this is completed, evaluators must not upload sensitive or real personal documents.

### D. Store lifecycle — BLOCKER
- Connect Studio UI to authenticated server APIs only after the authentication and tenant-isolation gates pass.
- Test create, list, read, update, and ownership boundaries for drafts in an isolated environment.
- Verify that drafts remain unpublished and cannot trigger domain, payment, or commerce provisioning.
- Test idempotency, validation, and error handling.

### E. Operational controls — BLOCKER
- Confirm backup and restore procedures for the relevant staging data before any migration or destructive action.
- Confirm monitoring, error reporting, rate limits, and a rollback path.
- Confirm that evaluator access can be revoked without deleting unrelated user or business data.
- Confirm that the evaluator environment is clearly labelled as test/preview.

## 4. Acceptance test plan

Run only against a disposable isolated environment with synthetic fixtures:

1. Authentication: valid login, invalid login, logout, expired session, CSRF rejection, recovery flow.
2. Registration policy: only explicitly invited evaluators can obtain access; unknown registrations are rejected.
3. Isolation: user B cannot access user A's profile, projects, workspaces, store drafts, service requests, or files.
4. Roles: owner/admin/editor/viewer permissions match the approved matrix.
5. Store drafts: create and retrieve a draft; duplicate attempt IDs are idempotent; conflicting reuse is rejected; no publication or payment occurs.
6. Documents: disallowed files are rejected; allowed test files are quarantined, scanned, encrypted, and accessible only to authorized principals.
7. UI: no fake sign-in, role switching, or mock data is presented as real persisted server data.
8. Mobile and desktop: verify Arabic RTL, English LTR, responsive layout, and accessible error states.
9. Recovery: restore the isolated environment from backup and confirm the test fixtures remain consistent.

Record for each test: environment, commit SHA, test identity (synthetic label only), request/response outcome, timestamp, and pass/fail. Never record passwords, tokens, session cookies, private document contents, or personal data.

## 5. Go / no-go decision

**Current decision: NO-GO for evaluator access on the production-limited portal.**

A limited beta can be approved only after:
- all blockers A–E have evidence of completion;
- the UI uses real server authentication rather than local demo identity;
- tenant-isolation and file-safety tests pass in isolation;
- registration/invitation controls are verified;
- the owner explicitly approves the exact target environment and deployment.

## 6. Change-control boundaries

This work does not authorize:
- publishing or deploying a Worker or frontend;
- changing DNS, domains, Cloudflare bindings, secrets, or environment flags;
- enabling payments, payouts, subscriptions, or automatic store publication;
- running POST/PUT/DELETE tests against the live portal or live D1/R2;
- deleting test accounts, database rows, files, repositories, or source copies;
- accepting real customer information or sensitive documents.

Any such action requires a separate explicit approval after a backup and impact review.
