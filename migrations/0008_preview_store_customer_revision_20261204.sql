-- 0006 creates revision on fresh preview databases. Keep this follow-up
-- migration replay-safe for databases where 0006 already ran.
CREATE INDEX IF NOT EXISTS idx_store_customers_store_revision
  ON store_customers(store_id, revision);
