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
