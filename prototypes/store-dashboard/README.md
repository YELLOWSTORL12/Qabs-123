# Store dashboard prototype

A local-only responsive Arabic prototype, not integrated with accounts, stores, subscriptions, payment, shipping or publishing. The CSV control parses a selected file in the browser and displays up to 20 rows; it neither saves nor imports. Do not deploy it or handle real customer data until authentication, tenant isolation, permissions, product validation and security review are complete. Values are displayed as text, not markup.

From the repository root, run `node tools/serve-store-dashboard-preview.mjs` and open the local URL printed by the server. The server listens only on loopback. No third-party requests are made.
