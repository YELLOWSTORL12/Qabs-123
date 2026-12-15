# Store dashboard prototype

A local-only responsive Arabic prototype, not integrated with accounts, stores, subscriptions, payment, shipping or publishing. The CSV control parses a selected file in the browser and displays up to 20 rows; it neither saves nor imports. Do not deploy it or handle real customer data until authentication, tenant isolation, permissions, product validation and security review are complete. Values are displayed as text, not markup.

From the repository root, run `node tools/serve-store-dashboard-preview.mjs` and open the local URL printed by the server. The server listens only on loopback. No third-party requests are made.

## Existing-section inventory
The 17 section names are taken from `infrastructure/cloudflare/workers/qabs-digital-portal-staging/workspace-stores-ui-packed.mjs`. A route or source file does not establish that a service is deployed, complete, authorized, integrated or production-ready. The cards are informational; they do not open or modify the existing app. Payment, publishing, digital delivery and third-party integrations are not claimed to be operational.

The identity form and review use in-memory state only. Reloading loses the data; there is no account access or database write. Country options reuse the current repository list. Do not use this preview as an actual store-creation flow.

The template picker reads the existing packed catalog and temporarily selects only its key. It does not create a template draft or apply a theme. AI generation and template upload are unavailable and are labelled accordingly.

The CSV preview also supports explicit column mapping and local validation against a subset of the existing product-import code (up to 100 records; title, optional description, integer price_cents and stock). The existing commerce code uses USD cents, not the store preference currency; no conversion is performed. Results are not sent or saved, and backend validation, authorization, currency handling, tenant isolation and deployment remain separate requirements. Do not use real customer data in this prototype.
