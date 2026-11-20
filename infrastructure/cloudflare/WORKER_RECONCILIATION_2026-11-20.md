# Cloudflare Worker Reconciliation — 2026-11-20

Source: operator-provided comparison of 23 deployed Workers against source folders in this repository. The counts below are reported results; this document does not claim an independent re-run of every fingerprint.

## Summary

| Result | Count | Meaning |
|---|---:|---|
| File-level match | 15 | Compared source modules match the corresponding repository snapshots |
| Partial capture | 2 | Some modules match; additional source capture/review is needed |
| No dedicated folder found | 3 | No Worker-specific folder was identified; source may exist elsewhere |
| Comparison incomplete | 2 | GitHub request limits prevented complete inspection |
| Source unreadable | 1 | Runtime code bundle could not be retrieved |
| **Total** | **23** | |

## Per-resource findings

| Worker | Reported status | Next action |
|---|---|---|
| `qabs-commerce-reference-preview` | Partial: 43/44 modules match | Identify and capture/review the one unmatched module |
| `qabs-services-preview` | Partial: 5/42 modules match in inspected folder | Compare module-by-module; determine whether differences are missing, generated or obsolete |
| `qabs-stores-acceptance-preview` | No dedicated folder found | Search the full repository and branch history before capture |
| `qabs-unified-workspace-staging` | No dedicated folder found | Search full repository, PR branches and related service snapshots |
| `qabs-unified-workspace-staging-v2` | No dedicated folder found | Compare independently with v1; preserve service-binding relationship |
| Recovered dashboard Worker | Incomplete comparison | Retry bounded file batches and record exact omissions |
| Recovered formation Worker | Incomplete comparison | Retry bounded file batches and record exact omissions |
| `lingering-disk-d349` | Runtime source unreadable | Investigate module retrieval/format limitations; do not infer source absence |

The other 15 Workers were reported as file-level matches, including `qabs-stores`, `qabs-forms`, `qabs-digital-portal-staging` and the authentication Worker. Preserve their existing snapshots; do not rewrite them solely for cosmetic consistency.

## Required reconciliation evidence

For every Worker, capture only non-secret metadata:

- Worker name and retrieval timestamp.
- Source fingerprint or module-level hashes.
- Repository path and commit/ref containing the snapshot.
- Entry-point/module list and whether the comparison was exhaustive.
- Compatibility date/flags and non-secret runtime settings.
- Binding names and target resource identifiers (no secret values).
- Routes, service bindings and known consumers.
- D1 database and R2 bucket identifiers; no customer records or object contents.
- Build/test status and rollback reference.

## Safety constraints

- A file-level match is not proof of equivalent settings, bindings, data schemas or behavior.
- Do not delete, overwrite or retire any deployed Worker based on this report.
- Do not export D1 customer data, KV values, R2 objects or secrets to GitHub.
- Do not change DNS, routes, custom domains, checkout, live payment configuration or production deployments.
- Any runtime consolidation requires dependency tests, isolated data, rollback instructions and explicit approval.

## Exit criteria

- [ ] Resolve the 2 partial captures.
- [ ] Search and account for all 3 Workers without dedicated folders.
- [ ] Complete both recovered Worker comparisons.
- [ ] Resolve the unreadable Worker or document why retrieval is technically unavailable.
- [ ] Verify all bindings and consumers from current Cloudflare configuration.
- [ ] Add a tested rollback plan before proposing any runtime change.
