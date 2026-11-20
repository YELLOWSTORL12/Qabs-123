-- Add request-level idempotency without rewriting existing request rows.
ALTER TABLE service_requests ADD COLUMN idempotency_key TEXT;

CREATE UNIQUE INDEX IF NOT EXISTS uq_service_requests_tenant_idempotency
  ON service_requests(tenant_id, idempotency_key)
  WHERE idempotency_key IS NOT NULL;
