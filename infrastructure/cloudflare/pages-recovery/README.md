# Recovered Cloudflare Pages static deployments

Captured 2026-11-20 from the public deployment URLs. These are deployed HTML/JS/CSS artifacts, not original source repositories.

## qabs-workspace-reference-preview
- URL: https://qabs-workspace-reference-preview.pages.dev
- HTTP status: 200
- HTML bytes: 86,118
- Assets: `index-BVk04isV.js` (1,181,738 bytes), `index-DanJAkOr.css` (93,211 bytes)

## qabs-123-demo
- URL: https://qabs-123-demo.pages.dev
- HTTP status: 200
- HTML bytes: 32,128
- Assets: `index-ZZD2uktI.js` (540,564 bytes), `index-DUUsnhG8.css` (66,802 bytes)

## qabs-cloudflare-api
- Project subdomain `https://qabs-cloudflare-api.pages.dev` returned HTTP 404.
- The latest deployment URL `https://ad2f2a92.qabs-cloudflare-api.pages.dev` returned HTTP 200.
- Captured HTML bytes: 60,304.
- A JWT-like signed `meta` query parameter embedded in a link was redacted before committing. No other high-confidence credential pattern was found.

## qabs-services-complete
- Project subdomain `https://qabs-services-complete.pages.dev` returned HTTP 404.
- Latest deployment URL `https://85758a93.qabs-services-complete.pages.dev` also returned HTTP 404, despite the Pages API listing its deployment stage as successful.
- No source/static assets were recovered. Investigate deployment logs and build output before reconstructing.

## Security
- Only publicly served static build artifacts were recovered.
- High-confidence private-key, token-prefix, JWT, credential-URL, and bearer-token patterns were scanned.
- The signed `meta` token in the qabs-cloudflare-api page was redacted; no token was committed.
- No deployment secrets, server environment values, D1 data, KV values, R2 objects, or email messages are part of this capture.

## Limitations
- Minified JS/CSS are deployed builds, not original source files or source maps.
- Dynamic APIs, Worker code, server-side bindings, and unpublished files are not included.
- These artifacts are archival references and must not be deployed as the consolidated app without source reconciliation and tests.
