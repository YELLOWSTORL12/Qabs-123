# Isolated staging auth and Shopify sync local contracts

Source: YELLOWSTORL12/QABS-UNIFIED / agent/fix-staging-malformed-cookie-20261110.

Nine reviewed files archived: isolated staging auth, entrypoint and manifest guard with their tests; Shopify sync local contract and test; local contract note and staging consolidation decision. All nine destination blob SHAs match source. The Wrangler manifest was deliberately excluded because it contains environment-specific D1/R2 identifiers and bindings; no environment configuration was copied or applied. Shopify sync is synthetic/in-memory and does not connect to Shopify. Staging auth code is a candidate for review only, not enabled in the app. No tests run, no Cloudflare resources changed, no Shopify API calls, and no deployment occurred.
