# QABS Card Issuing Roadmap

## Phase 0 — Discovery (current)
- [ ] Inspect existing QABS auth, tenant model, RBAC, audit log, billing/ledger, notification, and migration conventions.
- [ ] Confirm legal operating model and customer eligibility by country.
- [ ] Shortlist licensed issuing/BIN sponsor and program-manager providers.
- [ ] Obtain sandbox documentation and commercial/territory requirements.
- [ ] Complete data-flow map and threat model.

## Phase 1 — Safe foundation
- [ ] Add isolated card-domain schema using existing migration conventions.
- [ ] Add provider adapter interface and deterministic fake provider for tests only.
- [ ] Add customer application and card metadata APIs.
- [ ] Add server-side tenant isolation and permission tests.
- [ ] Add audit events, idempotency store, webhook inbox, and outbox patterns.
- [ ] Add Arabic/English customer and admin screens behind a disabled feature flag.

## Phase 2 — Sandbox
- [ ] Implement one selected provider adapter after contract and API review.
- [ ] Integrate provider sandbox KYC/KYB and card lifecycle.
- [ ] Verify webhook signatures, retries, replay protection, and duplicate delivery.
- [ ] Test transaction lifecycle, reversals, refunds, disputes, fees, and reconciliation.
- [ ] Run automated security, authorization, tenant-isolation, and failure-mode tests.

## Phase 3 — Compliance and controlled pilot
- [ ] Obtain written legal/compliance approval for each launch territory.
- [ ] Complete issuer onboarding, AML/KYC operations, complaints, and fraud runbooks.
- [ ] Complete PCI DSS scope validation and independent security testing.
- [ ] Validate funds flow, safeguarding, ledger accounting, disclosures, and reconciliation.
- [ ] Approve operational staffing, incident escalation, and support SLAs.

## Phase 4 — Production (separate approval required)
- [ ] Owner explicitly approves production provider credentials and launch scope.
- [ ] Verify production environment bindings and secret storage.
- [ ] Run a limited, issuer-approved pilot with capped exposure.
- [ ] Monitor authorization rates, fraud, disputes, reconciliation, outages, and complaints.
- [ ] Expand only after documented go/no-go review.

## Explicitly out of scope until approved
No production deployment, DNS modification, live card issuance, real-money funding, customer migration, payment activation, or changes to existing QABS services are authorized by this roadmap.
