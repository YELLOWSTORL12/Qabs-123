# Papa Parse (vendored)

- Upstream: https://github.com/mholt/PapaParse
- Version: 5.7.0; tag commit: 555c1c1b6175e7a043adf8694983776a1e6fdeeb
- `papaparse.min.cjs` is the unmodified upstream `papaparse.min.js`, renamed for Node CommonJS. See LICENSE for the MIT terms.
- The Qabs helper is an isolated CSV preview for Node and the local browser prototype, not an importer or a deployed integration. It does not fetch URLs or write data. Run `node --test tests/product-csv-preview.test.mjs`.
- CSV values remain untrusted text. Escape them for HTML, and prevent spreadsheet formula injection if exporting them later. Validate product fields, permissions, tenant isolation, and destination separately before implementing import.
