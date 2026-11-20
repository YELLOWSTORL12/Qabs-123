# Service request CAS and document-link local contracts

Source: YELLOWSTORL12/QABS-UNIFIED / agent/service-request-cas-docs-20261109.

Four reviewed files archived: local service-request/document-link service, per-isolate CAS/idempotency coordinator, synthetic E2E test, and local contract note. All destination blob SHAs match source. The coordinator uses in-memory per-isolate maps and does not provide durable distributed CAS/idempotency. Document linking depends on injected principals, request and metadata providers; production route wiring is explicitly absent. The E2E test uses synthetic in-memory SQLite. No tests run, no D1/R2 resources touched, no migration, and no deployment occurred.
