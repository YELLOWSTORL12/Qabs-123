# QABS test matrix

Status: **BASELINE CREATED — MOST APPLICATION TESTS NOT STARTED**

| Test ID | Area | Environment | Status | Evidence required |
| --- | --- | --- | --- | --- |
| QABS-UNIT-001 | Foundation checks | GitHub CI | PASS/VERIFY | CI run URL |
| QABS-ISO-001 | Synthetic tenant policy | Local/CI | PASS/VERIFY | Test output |
| QABS-AUTH-001 | Registration/login/logout | Staging | NOT TESTED | E2E run |
| QABS-AUTH-002 | Password recovery and email verification | Staging | NOT TESTED | E2E run |
| QABS-AUTH-003 | MFA enrollment and challenge | Staging | NOT TESTED | E2E run |
| QABS-RBAC-001 | Admin, operations, finance, merchant, customer roles | Staging | NOT TESTED | API and UI evidence |
| QABS-TENANT-001 | Cross-tenant catalog/order isolation | Staging | BLOCKED | Isolation report |
| QABS-FILE-001 | File upload, temporary link, expiry, authorization | Staging | NOT TESTED | R2 evidence |
| QABS-STORE-001 | Create and approve a store | Staging | NOT TESTED | E2E run |
| QABS-CATALOG-001 | Product, collection, inventory lifecycle | Staging | NOT TESTED | API and UI evidence |
| QABS-ORDER-001 | Synthetic order lifecycle | Staging | NOT TESTED | API and UI evidence |
| QABS-SERVICE-001 | Service request through admin closure | Staging | NOT TESTED | E2E run |
| QABS-PAY-001 | Payment sandbox and webhook replay protection | Sandbox | NOT TESTED | Provider test evidence |
| QABS-AI-001 | AI credit limits and ledger | Staging | NOT TESTED | Ledger and limit tests |
| QABS-RTL-001 | Arabic RTL critical paths | Staging | NOT TESTED | Mobile screenshots/run |
| QABS-LTR-001 | English LTR critical paths | Staging | NOT TESTED | Mobile screenshots/run |
| QABS-PERF-001 | Performance baseline | Staging | NOT TESTED | Metrics report |
| QABS-REC-001 | D1/R2/KV restore and smoke tests | Isolated recovery | NOT TESTED | Recovery report |

A production release requires all release-blocking rows to be PASS with a reproducible evidence link. `BLOCKED`, `FAIL`, and `NOT TESTED` rows prevent release.
