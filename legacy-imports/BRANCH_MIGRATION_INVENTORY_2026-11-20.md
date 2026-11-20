# QABS source branch inventory — 2026-11-20

Central destination: `velouraa12-design/Qabs-123` (main).
Scope: branch metadata inventory only. No source refs were deleted, rewritten, or merged by this inventory pass.

## Enumerated source repositories

| Source repository | Enumerated branches | Pagination | Migration note |
|---|---:|---|---|
| `YELLOWSTORL12/QABS-UNIFIED` | 103 | 100 + 3; cursor exhausted | 103 branch refs identified. Main/default snapshot and selected reviewed files are only partially imported; branch-specific commits remain to be compared and preserved. |
| `velouraa12-design/qabs-unified-dashboard-template` | 7 | Single page | Main snapshot exists as encoded archive chunks; archive extraction and branch review remain outstanding. |
| `velouraa12-design/Qabs` | 1 | Single page | Only main exists in the enumeration. |
| `velouraa12-design/-Qabs1.store-` | 2 | Single page | `main` and `qabs/full-platform-audit-2026-11-17`; non-default branch not yet migrated. |
| `velouraa12-design/QABS-` | 8 | Single page | Seven non-default refs in addition to main; branch comparison/import outstanding. |
| `YELLOWSTORL12/Qabs1.store` | 1 | Single page | Only main exists in the enumeration. |
| `velouraa12-design/-qwer` | 3 | Single page | main plus `fix/align-esbuild-with-vite` and `security/p0-hardening`; differences documented in `legacy-imports/repositories/qwer/MIGRATION_STATUS.md`. |

## Migration safeguards

- A branch name being inventoried does not mean its commit history or files have been migrated.
- Do not delete any source repository until all relevant refs, tags, recoverable history, and non-sensitive files have been copied and independently verified.
- Keep user/customer records, password hashes, session tokens, secrets, private keys, and unreviewed access logs out of the consolidated repository.
- Do not blindly merge experimental or security branches. Compare their file-level changes, inspect security-sensitive diffs, and run the project checks before proposing integration.
- Snapshot imports into `legacy-imports/` preserve file contents for reference but do not preserve the original Git commit graph. A true history-preserving consolidation requires Git-level mirror/fetch/push operations or an explicit GitHub repository transfer; the latter transfers repository ownership and is not the same as consolidating multiple repositories into one.
- No Cloudflare, DNS, Shopify, checkout, payment, or production resources were changed in this pass.

## Next actions

1. Compare every non-default branch in the two large private repositories against its default branch; prioritize security and integration branches.
2. Import reviewed branch-specific files into clearly named legacy branch snapshots, avoiding duplicate or sensitive customer data.
3. Recover and inspect the dashboard template archive before importing extracted contents.
4. Verify target blob hashes and update the migration manifest.
5. Only then evaluate source-repository deletion, using the user's prior explicit approval and confirming that no unique recoverable content remains.
