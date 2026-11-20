# Source manifest comparison utility — review-only archive

Source: `YELLOWSTORL12/QABS-UNIFIED`, branch `tools/source-manifest-comparison`.
Preserved files: utility script, unit/CLI tests, and its documentation.

The tool compares declared relative paths, file sizes and SHA-256 strings in two JSON manifests. It does not hash actual source files, verify signed provenance, establish completeness, access cloud state, or select a source of truth. Treat manifests and output as potentially sensitive; use synthetic manifests only unless separately authorized.

The source branch contains many unrelated baseline files and diverges substantially from the current worker foundation. Only these three self-contained artifacts are archived here; no package files, workflow definitions, tenant-isolation experiments, manifests, customer data, or runtime files were imported.

This is not wired into Qabs-123 CI and has not been executed in the destination repository. Source remains unchanged. No deployment, Cloudflare, DNS, Shopify, payment, email, or customer data settings were changed.
