# QABS Studio — Home and Stores UI replacement
Date: 2026-11-21
Status: approved direction; implementation gated on recovering the active Studio source.

## Scope
Replace the current customer workspace Home and Stores screens with one cohesive QABS Studio experience. Keep the existing authenticated workspace and route model. The Stores screen must be a section of the same Studio shell, not a second dashboard.

## Visual direction
- QABS luxury identity: deep navy surfaces, restrained gold accents, warm neutral content backgrounds, Cairo-compatible Arabic typography.
- Arabic-first RTL, with responsive English/LTR support.
- Shared desktop sidebar and mobile navigation across Home and Stores.
- Consistent header, account context, active navigation, cards, tables, empty states, loading states, and error states.
- Avoid legacy teal/green merchant-dashboard styling and duplicate navigation shells.

## Home screen
- Welcome and account/workspace context.
- Summary cards sourced only from authenticated APIs: active stores, pending requests, service requests, and account status where available.
- Recent activity only when backed by a real endpoint.
- Clear actions to open Stores and request QABS services.
- No fabricated metrics, mock customer data, or false operational badges.

## Stores screen
- List only stores belonging to the authenticated workspace.
- Store status and available actions must reflect server responses.
- Create-store flow remains a draft/review flow; no automatic publication, billing, domain purchase, or payment activation.
- Preserve existing store/product/order records. No destructive migration or deletion.
- Empty, loading, unauthorized, and API-error states must be explicit.
- Keep store-specific operations scoped to the selected store and authenticated workspace.

## Integration and security
- Use the verified same-origin Studio API client and HttpOnly-cookie session boundary.
- Preserve CSRF protections on mutations.
- Do not connect demo/localStorage state to authoritative customer data.
- Require two-workspace/two-store isolation tests and authorization tests before enabling mutations.
- Do not introduce bearer tokens in browser storage or bypass the login flow.

## Acceptance gates
1. Recover the exact source ref for the active Cloudflare Pages Studio deployment before replacing deployed assets.
2. Confirm route map and API contracts from active source.
3. Implement Home and Stores in the existing Studio shell on an isolated feature branch/preview.
4. Run build, unit/contract, auth, CSRF, responsive, and tenant-isolation tests.
5. Review preview before any separately approved production promotion.

## Explicit exclusions
No production deployment, DNS/routing edits, customer-data changes, deletion, Shopify theme/checkout changes, payment activation, live billing, or public claims about unverified functionality. UK company formation remains excluded.
