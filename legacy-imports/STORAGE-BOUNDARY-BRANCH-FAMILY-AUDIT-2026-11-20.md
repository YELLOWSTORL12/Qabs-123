# Storage Boundary Branch Family Audit — 2026-11-20

## Scope
Read-only comparison of these source branches in `YELLOWSTORL12/QABS-UNIFIED`:
- `agent/storage-boundary-atomicity-retention-20261109`
- `agent/storage-boundary-claim-allowlist-20261109`
- `agent/storage-boundary-contract-20261109`
- `agent/storage-boundary-strict-input-20261109`
- Related `agent/document-metadata-contract-20261109`

No source branch was modified.

## Findings: repeated documentation
The following documents were byte-identical across the four storage branches checked:
- `docs/QABS_ENVIRONMENT_ISOLATION.md` — blob `d711df9c4b05c1849838bbc93e17e30b77a575d7`
- `docs/QABS_TEST_EVIDENCE_20261109.md` — blob `b05546f1ffe3d44c29e93439b81028a8ef864422`
- `docs/QABS_TENANT_ISOLATION_REPORT.md` — blob `cd6f324364783ec48180ec61fe899156cc3beb56`
- `docs/QABS_WORKER_SERVICE_MAP.md` — blob `3600134cfc20d8d34dd73b0872de0c480b5e5d10`
- `docs/security.md` — blob `b81d151fde1c090ae87b29d12f55a2a04dacf702`

The storage threat-model document differs between the atomicity branch and the claim-allowlist/contract/strict-input branches. These are revisions of the same design topic, not independent complete provider implementations. Previously imported storage threat-model material should be reconciled before importing another copy.

## Storage implementation comparison
The same path, `services/storage-boundary/index.mjs`, has four different blobs:
- atomicity-retention: `be6415d088927c25ee028bf10e750aaa0f9c95b1`
- claim-allowlist: `ee96f7970c9417df2fa01567d540a76652f33f84`
- contract: `5836286c2129494d07fb0c873e37026cc0de3d57`
- strict-input: `90d41b35e13c944d106505cde2b2259073cc5a66`

Their test files also differ. Shared behavior includes metadata-only reservation validation, tenant/document/intent binding, content-type and size checks, expiry, idempotency conflict checks, and claim state transitions. The variants must not be combined by cherry-picking individual files without matching tests and contracts.

## Blocking architectural limitations observed
The inspected atomicity-retention implementation stores records in an in-process `Map` and uses an in-process promise-lock map. This is process-local coordination only:
- it does not provide cross-isolate or cross-instance atomicity;
- it does not provide durable persistence or crash recovery;
- its cleanup removes expired in-memory records, not durable objects;
- it contains no R2/D1 provider adapter, authorization layer, byte ingestion, malware scanning, signed URL issuance, or production retention workflow.

Consequently, the branch name or local tests do not establish distributed atomicity, durable retention, or secure tenant-isolated file storage. A worker restart or another isolate would not share this state.

## Related shared paths
Across the four storage branches, these files were identical:
- `services/document-metadata-index.mjs` — `a3d7fa38a994436d859ebc9fce4eb1c26d59b798`
- `services/document-metadata/route.mjs` — `5d2559327da4a622590f1f7bfff771b172efa038`
- `services/service-requests/route.mjs` — `e485591158699986bf528e462623e310bf582815`

The document-metadata contract branch did not return a readable copy of the storage-boundary file at the checked path; no assumption is made about its full tree.

## Decision
- Do not import or activate storage implementation code from these branches yet.
- Do not apply migrations or configure R2/D1 based on these local contracts.
- Preserve source branches unchanged.
- Reconcile existing archived documentation by blob/path before any further import.
- Revisit implementation only after a durable provider design, server-side authorization, cross-tenant negative tests, cross-isolate concurrency tests, crash/recovery tests, and retention/deletion evidence exist.

## Safety
This is a documentation-only audit. No active application code, workflows, migrations, secrets, Cloudflare resources, DNS, Shopify, checkout, payments, or customer data were changed.
