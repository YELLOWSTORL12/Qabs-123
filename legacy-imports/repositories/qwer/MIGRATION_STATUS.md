# QWER migration checkpoint

Source: velouraa12-design/-qwer
Source branch: main
Source commit: b04f6f741e8e981cb22a5cacdd735e9639406421
Target: velouraa12-design/Qabs-123
Target branch: main

## Verified snapshot status
- Source tree contains 67 blob files.
- 63 files were copied into `legacy-imports/repositories/qwer/main/`.
- The copied files were committed in successive migration commits and the target main ref update was confirmed.
- This is a file snapshot, not a preservation of the source Git history.

## Deliberately pending
- `data/qabs_storage.json`: contains user/customer-like records; excluded pending a secure, approved data-handling path.
- `public/assets/aistudio/QABS-v14-draft-partial-home-mobile_2d07846d.zip` and `QABS-v14-homepage-partial_0d935193.zip`: archive contents not yet inspected for secrets or personal data.
- `public/assets/aistudio/applet_access_history_2b02228a.json`: external app access-history metadata; excluded pending review.
- Source branches `fix/align-esbuild-with-vite` and `security/p0-hardening`: branch-specific differences and history still need separate review/import.

## Safety
- `.env.example` was copied; it contains variable names with empty values only.
- No source repository was deleted.
- No Cloudflare, Shopify, DNS, payment, or production resources were changed.


## Branch review — 2026-11-20

Compared source branches against `main`:

- `fix/align-esbuild-with-vite`: diverged (3 commits ahead, 2 behind); only two file changes: `.github/workflows/ci.yml` removes the npm cache setting, and `package.json` changes one dependency/configuration line. The branch head commit is `a7bd6f6f7dd37b259515caafc5fba3b2c019f60c`. This is a small build/CI-specific change set; it is documented but not merged into the central application because branch integration requires a clean build/test run.
- `security/p0-hardening`: diverged (3 commits ahead, 2 behind); changes include `.env.example`, CI, `.gitignore`, `package.json`, security tests, and major deletions from `server.ts` and `data/qabs_storage.json`. The removed storage file contains user/customer records, password hashes and session tokens, so it remains excluded from the import. The large `server.ts` deletion is not safe to apply without a complete code review and tests. Branch head: `0837563b841b5ee001136107a02b58bb7ce7712e`.

**Decision:** both branch histories are identified; neither branch is represented as fully migrated or merged. Keep source repositories until all branch-specific changes are reviewed and verified. No source branch or repository was deleted.
