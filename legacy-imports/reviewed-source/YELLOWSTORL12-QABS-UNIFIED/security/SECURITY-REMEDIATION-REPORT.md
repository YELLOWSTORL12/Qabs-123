# Phase 2 supplied script — security review

## Decision: BLOCKED / do not run or deploy

The supplied master script is not executed, is not a safe resumable deployment tool, and is not an accepted security fix. This review reproduces selected behaviors using a **minimal, separate synthetic fixture**, not the entire script or production. Local green tests indicate successful demonstrations, not remediation. Review the accompanying executable test and output.

## Findings

| Severity | Finding and evidence | Status / mitigation required |
|---|---|---|
| Critical | `app_set_tenant` trusts arbitrary input and `app.current_tenant`; the shared SQL role can set B and read B. Two direct-SQL variants reproduced locally. | BLOCKED. Bind tenant context to a verified, unforgeable server-side principal at the DB trust boundary; constrain direct SQL. The separate role/session_user mapping control demonstrates one limited option and requires separate credentials, lifecycle, scaling and privilege review. |
| Critical | `requireSession` only decodes JWT claims. Locally, an unsigned, expired synthetic bearer was accepted by the equivalent decode-only expression. No signature, issuer, audience, expiry, role or membership validation. | BLOCKED. Use a verified session or vetted token verifier and enforce server-side membership/authorization; test revocation, expiry and attacks. No fake session implementation is an acceptable fix. |
| High | Independent store and tenant FKs allow A's order to point to B's store. Reproduced with RLS active; a composite tenant/store FK rejected this specific mismatch. Similar cross-tenant relations need review, including membership mappings. | BLOCKED. Add correctly scoped constraints to a new isolated design; no production migration without separate approval. |
| High | The script omits RLS from `user_roles` and `role_permissions`; broad grants and missing composite relationships require an explicit privilege/tenant model. | NOT TESTED end-to-end. Review all join tables, permissions and administrative operations. |
| High | The proposed hosting worker serves ciphertext for any `tenants/` key without authentication. A single master key holder can derive tenant keys; local crypto shows cross-key decryption fails but also shows that the master holder can decrypt both tenants. | BLOCKED. Encryption is not authorization, tenant isolation, key lifecycle or file access protection. R2 isolation and direct access remain unproven; PR #9 is unchanged and remains a reference. |
| High | Optional R2 section prints the generated `MASTER_KEY` into the captured log and attempts bucket/secret changes without verified resource isolation or cost review. | PROTECTED / NOT RUN. Never log or commit keys; do not change cloud resources under this experiment. |
| High | `docker rm -f qabs-pg` uses a fixed existing name and can delete an unrelated container; fixed port, weak static test credentials and restart behavior are unsafe. | NOT RUN. The isolated regression uses a unique temporary directory, random credentials and loopback ephemeral port instead. |
| Medium | Shell initializes the log before `git clone ... .`, making an empty clone directory non-empty. `checkout -b ... || true` can hide errors and leave the current branch active while writing. Blanket `|| true` masks failures. | NOT RUN. Never write or push without verifying branch and command results. |
| Medium | License report path is relative after `cd /tmp/lic`; missing subscription/AI directories can interrupt the script. Documentation hardcodes claims before evidence; R2 fixture uploads arbitrary bytes rather than testing encryption. | NOT RUN. Derive claims from observed results and distinguish fixtures from real integrations. |
| Medium | `current_setting(... )::uuid` raises `22P02` locally after COMMIT when transaction-local setting becomes empty, instead of returning zero rows as the script expects. | Reproduced locally; use a fail-closed context design and explicit reset/error tests. |

## Local evidence and limits

- 13/13 checks behaved as expected on local embedded PostgreSQL plus local Node crypto, synthetic records only. Four deliberately demonstrate exploitable patterns; another demonstrates the shared-master-key limitation.
- No production SQL, real authentication, R2 object, Cloudflare worker, email, payment, staging service or customer record was exercised.
- Existing PR #9's direct filesystem access finding is still open; this experiment does not close it.
- Human independent review, enforced branch protection, trusted source provenance and isolated staging remain separate release gates. Do not merge or deploy on a green synthetic job alone.

## Next work

Design and review a verified tenant principal and database privilege boundary; implement and test verified browser sessions; enforce tenant-consistent composite relationships and role tables; design authenticated file access, separate key access and rotation; run independent staging tests using approved isolated resources; obtain human review. No DNS, production DB, Shopify, payment, live Worker or billable resource changes are authorized here.
