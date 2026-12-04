# Auth pilot cleanup experiment — draft only

This experiment is based on PR #216 head 5127319e69cc4e0ef1cc991bb90a5a85bfb9004b. It is not a deployment or a production-ready security fix.

`AUTH_TEST_SCOPED_CLEANUP=true` changes email and MFA expired-challenge cleanup to the current email or user in order to limit the scope of this isolated pilot. Without the flag, the original global cleanup remains unchanged. The flag does not itself prove isolation or enforce a safe environment. Do not configure it on a real service without independent review.

The patch still deletes expired challenges for the current account. Token consumption, logout and pre-verification revocation can also delete or update records. Therefore this change does NOT satisfy a blanket no-deletion requirement and MUST NOT be used on a database holding customer data. Other destructive paths and side effects require review. Per-account cleanup may retain expired records for inactive accounts; review retention, storage growth, abuse, indexes, query plans and concurrency before any rollout.

## Local test only

Run with Node 24: `node --test audit/auth-pilot/guarded-auth-check.mjs`.

The tests use an in-memory SQLite database and fake email, not Cloudflare D1, a live Worker, real OTP delivery, a full browser or production. The request guard is a local experimental harness, not a deployed or reviewed security boundary. Fixtures are a copy of the base schema proposed in PR #218, used in memory only; they are not a new migration or authority to apply SQL to any database. IF NOT EXISTS does not prove existing tables have compatible definitions. No real credentials or customer data are used.

Do not merge or deploy on the strength of these tests. Before integration, verify a fresh isolated database, its bindings and deletion rules; configure a dedicated test mail key securely; complete independent security and privacy review, live integration tests and the applicable owner approvals. PR #216 and #218 remain separate and require review.
