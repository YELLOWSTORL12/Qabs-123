# Source-manifest comparison — non-production

This utility compares two existing JSON manifests containing `files` records with relative `path`, nonnegative integer `size`, and 64-character hexadecimal `sha256`. It compares the declarations only: it **does not hash files**, verify a snapshot, prove original provenance, prove completeness, access cloud resources, modify sources, or decide a source of truth. Protect source manifests and output: file paths can themselves be sensitive. Never use real customer data or commit private manifests or secrets.

```sh
node --test tests/source-provenance/compare-source-manifests.test.mjs
node scripts/compare-source-manifests.mjs left.json right.json > comparison.json
node scripts/compare-source-manifests.mjs --strict left.json right.json > comparison.json
```

Results group paths as `identical` (declared SHA-256 and size agree), `different`, `only_left` or `only_right`. Input must have unique, valid relative POSIX paths with no traversal or control characters; malformed manifests fail closed without displaying their contents. Exit status: 0 for a valid comparison in normal mode; strict mode returns 1 on any difference; 2 for unreadable/invalid inputs. A match proves equality of declared hashes and sizes only. Obtain trusted signed/provenance information and independently hash originals before accepting them.

## Local evidence, prior snapshot manifests

In a local run against the previously recorded `engineering-v2-baseline.json` and `worker-snapshot.json`, respectively 208 and 209 entries were compared: 208 matching declarations, 0 changed, 0 left-only and 1 right-only (`qabs-engineering-isolated-preview/worker.mjs`). This reproduces the prior 208/209 reconciliation for these two manifests, not a fresh Cloudflare or original-source comparison. No manifest contents or customer data are copied to this repository. Local synthetic tests exercise validation, comparison and exit statuses; CI results must be checked separately.

## Release gates

This is a documentation and comparison aid, not platform integration. Original sources, independent review, enforced branch protection, secure authentication, tenant isolation, backups and isolated-staging acceptance remain unresolved. No production, DNS, payment, Shopify or customer data access is required or authorized.
