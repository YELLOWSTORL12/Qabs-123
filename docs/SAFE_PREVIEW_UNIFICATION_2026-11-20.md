# Safe preview unification — initial source capture

This branch starts from main commit d37dcdfebfd77136aa8ca2c3e583274e231c44c0. It is not a deployment branch.

## Captured module

- `infrastructure/cloudflare/workers/qabs-commerce-reference-preview/settings-api.mjs` was missing from the main snapshot.
- The module was copied from the existing `migration/capture-worker-sources-20261120` branch and compared against the Cloudflare Worker download on 2026-11-20. Git blob SHA-1 in both sources: `a5732f7f77691cdbf69513581b4a418c4c21a9af`.
- It is archived runtime source, not proof that this component is integrated, secure, or functional in the unified app. It was not deployed or connected to any database.
- `node --check` passed for this file. A local basic credential-pattern check was reviewed; GitHub Advanced Security secret scanning was unavailable. This is not a comprehensive security audit.

## Remaining gates

Review remaining missing modules and branches and run dependency, authentication, authorization, tenant-isolation, build and integration tests. Resolve overlapping API routes and preserve D1/R2/service bindings before proposing a preview cutover. Do not modify DNS, production, payments, or delete resources.
