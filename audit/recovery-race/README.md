# Password-recovery batch race — draft only

Based on PR #216 head 5127319e69cc4e0ef1cc991bb90a5a85bfb9004b. With the original source, the token can expire or disappear after its initial lookup: the guarded password update changes zero rows, but three unguarded deletes in the batch can still remove MFA challenges, MFA setups and other recovery tokens before the handler returns 401. This was demonstrated with synthetic records in local SQLite. It is not evidence of affected real accounts.

This proposal uses one application-clock cutoff and applies the same token-existence guard to every batch operation, retaining the token until the last statement. It does not change the expected deletion of the account’s sessions and challenges when a valid reset succeeds. Timestamp validity is assessed before the batch, not at its eventual execution time; review that trade-off and D1 transactional behavior. This is not proof of D1 concurrency correctness.

Run with Node 24: `node --test audit/recovery-race/recovery-race-check.mjs`. The four deterministic tests use SQLite in memory and a D1-shaped adapter, no Cloudflare, customer data, real secrets or mail. Before this patch 2/4 pass; after this patch 4/4 pass. The seven-table schema fixture is extracted from the proposed PR #218 base schema; it is not a migration and must never be applied to a live database.

Do not merge or deploy without independent security review, D1 integration and concurrency tests, authorization for the expected token and session revocations, and release gates. Review the entire reset flow including email delivery, cleanup of expired tokens, and enumeration protections separately.
