# Security blocker remediation — 2026-11-06

## Implemented / evidence
A local-only candidate demonstrates direct SQL tenant isolation using PostgreSQL 18.6 RLS and distinct, non-superuser tenant logins. Code `experiments/postgres-rls/run.mjs` (SHA-256 `fabaca2a7f1561ebe167a9eaa7b9ec580cfefd50cb6140765991e92c84e011bb`), code commit `73af48ec39cbb22073c588c7aa5eed67972ad8ca`; results in `experiments/postgres-rls/local-results-20261106.json`. 58/58 passed locally, no failures. Previous auth experiment: 59/59 tests passed locally on Node 24.14.1. Those are separate test sets; CI and staging are not implied.

## Blockers
- Direct database and filesystem access remains possible in the old SQLite experiment. The PostgreSQL proof of concept is not integrated and does not protect real file bytes; it is not a production remediation.
- The only visible collaborator is the PR author; no independent human reviewer has been assigned. Comments requesting independent review were added to PRs 1, 2 and 3, but they are not formal requests to a named reviewer.
- `main` was reported unprotected at audit; the connector cannot configure or verify full rulesets. PRs 1–3 remain open and unmerged. A successful CI check does not enforce protection.
- Original QABS source/commit not established; no commerce engine is approved. See source report.

## Environment classification
| Scope | Environment | Result |
| --- | --- | --- |
| RLS direct SQL, 5 synthetic resource tables | local temporary PostgreSQL 18.6 | 58 passed / 0 failed |
| Existing login/API/SQLite/files experiment | local Node 24 | 59 passed / 0 failed |
| RLS harness | CI | not executed by current workflow |
| Sessions and RLS | independent staging | not tested |
| Sessions and RLS | production | not tested / not authorized |

No production, payment, Cloudflare, Shopify or DNS change. Stage exit is BLOCKED until independent review, protected main, direct DB and file isolation in the intended architecture, independent staging and other security requirements are proven.
