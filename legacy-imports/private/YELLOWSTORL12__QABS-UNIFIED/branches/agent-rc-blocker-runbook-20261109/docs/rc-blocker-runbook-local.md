# Local blocker runbook — non-executive RC follow-up

This runbook is a planning and evidence contract only. It is intentionally non-executable: it does not call a provider, alter D1/R2/Cloudflare, run hosted CI/E2E, perform a migration/backfill, change production code, delete data, or authorize RC.

**Current disposition: RC = BLOCKED.** Every workstream below is `NOT RUN` until its preconditions, owner, evidence, and rollback plan are approved separately.

## Operating rules

- Use synthetic tenants, principals, records, revisions, provider responses, and timestamps for local rehearsal.
- Do not place credentials, provider IDs, payment IDs, customer data, object keys, URLs, or secret values in fixtures, logs, screenshots, or evidence.
- Read and inventory first; do not infer hosted behavior from a local fixture.
- A local PASS can close only a local contract question. It cannot close a durable, provider, migration, hosted, or production gate.
- Stop immediately on cross-tenant visibility, unexpected field projection, non-atomic write, replay ambiguity, or secret-scan failure.

## Workstream 1 — durable CAS, idempotency, and retry-after-commit

**Status:** `BLOCKED / NOT RUN` — only local contract and fake-provider evidence exists.

**Preconditions**

- Approved transition matrix with actor, canonical role/alias behavior, tenant scope, expected revision, status predicate, and error mapping.
- Chosen durable boundary with a conditional predicate covering the record identity, tenant, expected revision/status, and the authoritative update timestamp or version.
- Explicit idempotency scope: tenant + actor/principal + operation + intent key; intent keys must not be reused after expiry or deletion.
- Decision on result retention, expiry, conflict semantics, and the timeout-after-commit recovery response.
- Fault-injection harness that can fail before commit, after commit, before response, and during replay without contacting a real provider.

**Non-executive rehearsal**

1. Verify the contract and fixture reject stale revision, wrong tenant, invalid transition, intent conflict, expired intent, deleted/tombstoned intent, and replay with a different binding.
2. Model two concurrent writers against one synthetic row and require exactly one winner; the loser must observe a conflict without a second side effect.
3. Model failure-before-commit and require a safe retry with the same intent; model failure-after-commit and require a durable result lookup rather than a second mutation.
4. Record only status codes, bounded error codes, revision transitions, and redacted result hashes in evidence.

**Rollback / abort**

- Do not enable the mutation path if any predicate, replay, or timeout outcome is ambiguous.
- Disable the local feature flag or revert the unmerged contract change; preserve the synthetic fixture for diagnosis.
- Never repair ambiguity by weakening the predicate, reusing an intent key, or adding an unreviewed external store.

**Owner and required evidence**

- Owner: storage/transaction contract owner with auth/session owner.
- Evidence: schema/contract diff, deterministic unit tests, atomic race test, before/after-commit fault matrix, idempotency retention/expiry table, and independent review.
- Gate remains blocked until durable implementation and hosted/staging evidence exist.

## Workstream 2 — provider retention, deletion, and orphan reconciliation

**Status:** `BLOCKED / NOT RUN` — fake provider only; no external provider or bytes used.

**Preconditions**

- Provider contract approved for retention, deletion, tombstones, legal holds, retries, and eventual consistency.
- Explicit mapping from internal tenant/document/intent identity to provider references without exposing those references in API projections.
- Reconciliation policy for missing, duplicated, expired, deleted, and orphaned records; bounded retry and quarantine behavior.
- Synthetic provider implementing success, timeout, duplicate, not-found, delayed-delete, and partial-failure responses.

**Non-executive rehearsal**

1. Run the fake provider only with synthetic records and verify tenant binding, expiry, tombstone visibility, delete idempotence, and no key/URL leakage.
2. Create a read-only reconciliation report containing counts and opaque test labels only; do not mutate or delete records.
3. Verify that an orphan is quarantined for review rather than automatically reclaimed when ownership is uncertain.

**Rollback / abort**

- Stop reconciliation and deletion on any ownership mismatch, provider timeout ambiguity, or retention-policy conflict.
- Quarantine the synthetic case and preserve its audit evidence; no destructive retry is allowed without an explicit binding.
- External deletion, retention changes, and provider credential rotation are out of scope for this runbook.

**Owner and required evidence**

- Owner: storage/provider boundary owner plus privacy/data-retention owner.
- Evidence: approved provider contract, fake-provider test matrix, redacted reconciliation report, deletion proof, retention statement, and independent privacy review.
- Gate remains blocked until provider-specific guarantees and recovery behavior are verified in an approved isolated environment.

## Workstream 3 — durable audit and observability

**Status:** `BLOCKED / NOT RUN` — current audit evidence is bounded and local only.

**Preconditions**

- Event schema with actor, tenant, action, outcome, correlation ID, revision, and timestamp; no secrets, payloads, bytes, provider references, payment data, or raw tokens.
- Defined commit ordering: whether the audit event is part of the same durable transaction or has an explicit outbox/recovery contract.
- Retention, access, redaction, query, and incident-review policy approved by the audit/privacy owner.
- Failure semantics specified so an audit sink failure cannot silently create a second business mutation.

**Non-executive rehearsal**

1. Assert allowlisted event fields and bounded sizes using synthetic transitions.
2. Exercise success, authorization failure, stale conflict, invalid transition, timeout, and replay cases.
3. Verify exactly-once or explicitly documented at-least-once semantics at the durable boundary; local no-op sinks do not count as proof.

**Rollback / abort**

- Stop the transition if required audit durability cannot be established for a gate that requires it.
- Do not disable redaction or expand event payloads to aid debugging.
- Revert only the unmerged local contract or disable the synthetic sink; retain the failure case for review.

**Owner and required evidence**

- Owner: audit/observability owner with security/privacy owner.
- Evidence: event schema, redaction tests, ordering/failure matrix, retention/access policy, and independent inspection of stored samples.
- Gate remains blocked until durable, searchable, redacted evidence is available.

## Workstream 4 — migration and live-data validation

**Status:** `BLOCKED / NOT RUN` — no migration, backfill, dual-read, or production data access is authorized.

**Preconditions**

- Reviewed schema diff and compatibility matrix for old/new role values, revisions, tombstones, idempotency rows, and nullable/default behavior.
- Verified backup and restore procedure in a disposable synthetic environment.
- Written preflight checks, sample-size limits, stop conditions, checksum/reconciliation rules, and owner approvals.
- Dual-read/dual-write or shadow-read design with a bounded rollback window and no accidental production writes.

**Non-executive rehearsal**

1. Generate synthetic legacy rows containing canonical roles, aliases, missing fields, stale revisions, expired intents, tombstones, and duplicates.
2. Run a dry-run validator that reports planned changes without writing; compare counts, field allowlists, tenant ownership, and checksums.
3. Rehearse backfill order, dual-read precedence, conflict handling, and rollback against a disposable copy only.

**Rollback / abort**

- Abort on count/checksum mismatch, unknown role, cross-tenant row, duplicate uniqueness key, or unexpected null/default.
- Roll back by switching the reader to the prior contract and restoring the disposable snapshot; do not issue live destructive statements.
- Any real migration requires a separately approved change plan and is outside this runbook.

**Owner and required evidence**

- Owner: schema/data migration owner with tenant-isolation and release owners.
- Evidence: schema diff, dry-run report, backup/restore proof, compatibility matrix, rollback rehearsal, and signed go/no-go record.
- Gate remains blocked until live-data validation is explicitly approved and independently witnessed.

## Workstream 5 — hosted CI/E2E and staging isolation

**Status:** `BLOCKED / NOT TESTED` — local regression only; no hosted run requested or executed.

**Preconditions**

- Dedicated disposable staging account/resources with verified tenant isolation; no production bindings, shared D1/R2, real payments, or customer data.
- Hosted CI checks for unit/contract tests, secret scanning, dependency checks, race/retry probes, and API/E2E coverage.
- Synthetic seed/reset mechanism, test identities, audit capture policy, and explicit cleanup/retention plan.
- Network/route inventory proving staging hostnames and service bindings cannot reach production data or credentials.

**Non-executive rehearsal**

1. Review workflow definitions, required checks, permissions, environment variables, and artifact redaction without triggering a run.
2. Validate the proposed test matrix on local fixtures: auth/RBAC, tenant isolation, strict routes, transitions, CAS, idempotency, documents, deletion, and retry faults.
3. Define the hosted run order, expected artifacts, failure thresholds, and stop conditions before requesting execution.

**Rollback / abort**

- Cancel before execution if any binding, secret, tenant, or data source is ambiguous.
- Stop a run on cross-tenant visibility, production network access, secret exposure, or unbounded mutation.
- Remove only disposable synthetic resources through the approved staging cleanup plan; no production cleanup is part of this runbook.

**Owner and required evidence**

- Owner: CI/release owner with platform isolation and security owners.
- Evidence: workflow review, staging isolation proof, check-run links, redacted artifacts, E2E matrix, race/retry results, and cleanup confirmation.
- Gate remains blocked until hosted CI/E2E and staging isolation pass independently.

## Completion record

A blocker may move out of `BLOCKED` only after its owner supplies the listed evidence, an independent reviewer confirms the preconditions and rollback path, and the change is explicitly scoped to the approved environment. This document itself performs none of those actions and makes no readiness claim.
