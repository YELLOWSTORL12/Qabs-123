# Authentication experiment: bounded async password checks

## Change
On the synthetic, loopback-only authentication experiment from PR #3, password verification uses Node's asynchronous `scrypt` and a per-process limit of four in-flight password checks. Overload returns a generic 503 and new requests can succeed after checks finish. Fixture construction still uses synchronous scrypt; this is not a deployment-ready identity system.

## Local evidence
The integration suite was run four times against the modified code: 23/23 tests passed on each run. The new test sends 24 concurrent login requests, observes both 200 and 503, and checks recovery. Existing tests cover password denial, random hashed bearer sessions, logout, expiry, membership removal, and tenant-scoped file and product access. Data is synthetic; node:sqlite remains experimental. `node --check` passed. This concurrency test depends on local scheduling, so CI stability and load behavior still require evaluation. This branch is based on PR #3, not merged.

## Security limitations / do not deploy
This cap is not per-account, per-IP, distributed rate limiting, or protection against credential stuffing; shared saturation can deny service to legitimate users. No proxy trust, backoff, lockout policy, cross-instance coordination, audit or alerting exists. Async KDF still consumes threadpool and memory; saturation and limits require deployment-specific load tests. SQLite and local files remain directly accessible to the hosting process. Browser cookies, TLS, CSRF protection, session rotation, reset, registration, verification, MFA, durable sessions, and independent review remain absent. Do not use real customers or treat this as production authentication.
