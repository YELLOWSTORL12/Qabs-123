# QABS integration candidate review — 2026-11-20

## Candidate identified
- Source repository: `YELLOWSTORL12/QABS-UNIFIED` (private)
- Source branch: `integration/merge-seven-repositories`
- Source commit: `53538aa3440ab56388002c090276f4d11ca3ebe6`
- Tree: `350de43308b4c8dcca2305957e8a165791b7936b`
- Snapshot: 204 files, approximately 9.2 MB.

## Why this is the strongest integration candidate found
The branch contains an `apps/qabs-platform` workspace that already combines the public landing page, customer portal, store builder, billing, admin, template hub, and shared modals into one React application. Its own merge manifest records successful archive restoration and prior CI build checks for the source applications.

## Security and architecture blockers — do not merge into the root yet
The source branch's own security review identifies the following unfinished work:
1. Admin guard/session hydration is not consistently server-authoritative.
2. Preview/mock data and local React state still represent some business operations; API failures can be swallowed.
3. Backend remains Express + local JSON, not Cloudflare Workers + D1.
4. Tenant-isolation and complete customer-journey E2E tests are not yet proven.
5. ZIP backups and selected source data were intentionally excluded pending isolated review.

## Safe next sequence
1. Preserve the candidate branch as an archived source snapshot.
2. Review the app's auth/session flow and remove client-trusted role assumptions.
3. Define Worker-compatible API contracts and D1 schema/migrations in an isolated staging plan.
4. Add tenant-boundary, auth, persistence, and failure-state tests.
5. Deploy only to a separate preview environment after those gates pass.
6. Keep Shopify checkout, payment activation, DNS, production resources, and customer databases untouched until separately approved.

## Current decision
This document records an evidence-based candidate and its known blockers. It does not copy or execute source code, change the app root, or claim the platform is production-ready.
