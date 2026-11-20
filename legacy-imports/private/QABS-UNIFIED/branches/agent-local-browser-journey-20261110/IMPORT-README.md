# Local CAS, role compatibility and browser rehearsal

Source: YELLOWSTORL12/QABS-UNIFIED / agent/local-browser-journey-20261110.

Ten files archived: metadata-only fake conditional-storage contract and tests; non-executable tenant-role migration/schema compatibility notes and fixtures; and local-only browser rehearsal docs/test. Every destination blob SHA matches source. The CAS provider is fake/in-memory and does not provide R2 persistence, URLs, or retention guarantees. The role migration fixture is explicitly non-executable and no schema was applied. Browser rehearsal is loopback-only with synthetic identities and in-memory SQLite; it needs Node 22, Playwright and Chromium to run. No tests run during transfer, no D1 migration applied, no external service contacted, and no deployment occurred.
