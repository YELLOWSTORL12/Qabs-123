# Import review — Shopify sync local contract

Source: `YELLOWSTORL12/QABS-UNIFIED`
Branch: `agent/shopify-sync-guard-20261109`
Path: `docs/shopify-sync-local-contract.md`
Source blob SHA: `4bcb09f926fe6a828ea76840550c549cf734fc84`

## Findings
- The document describes a provider-neutral, local synthetic contract only.
- It proposes raw-body HMAC-SHA256 verification, tenant/shop/event scoping, idempotency fingerprints, strict input rejection, and conflict behavior.
- The described store is in-memory and test-only. It does not establish durable persistence, crash recovery, actual Shopify webhook delivery, or production tenant isolation.
- The source's reported local test counts are historical source-branch claims, not tests run in Qabs-123.
- No Shopify API access, webhook secret, store data, product/order mutation, or live integration is included.

This document is preserved as reference-only archive material. It must not be treated as an active integration or current Shopify readiness evidence. Source repository and source branch were not changed.
