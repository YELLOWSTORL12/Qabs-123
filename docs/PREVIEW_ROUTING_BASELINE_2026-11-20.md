# Preview routing baseline and collision gate

This is a local-only safety model for the current `qabs-123-preview-c31cc600` Worker. It is not a deployable entrypoint and does not redirect any traffic.

The local test compares eleven representative request paths/methods with the captured Worker using fake API and frontend responses. Two tests passed locally on 2026-11-20; no network or Cloudflare service was called. These tests do not prove authentication, tenant isolation, persistence, service-binding compatibility, or readiness for deployment.

The forms and digital portal Workers both have a `/api/requests` contract. The model explicitly marks that collision; it does not select a backend. The forms Worker also restricts origins and Turnstile hostnames, so it cannot simply be forwarded from the preview domain as-is. A deliberate route and client contract, isolated infrastructure, security review, and end-to-end tests are required before cutover.

Preserve the existing API binding, frontend origin, partnerships redirect, databases, secrets and rollback path until a reviewed replacement has passed isolated tests. No DNS, production, payment, or customer-data change is part of this branch.
