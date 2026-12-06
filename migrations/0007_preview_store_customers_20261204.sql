-- Owner-scoped customer records for isolated QABS Preview.
CREATE TABLE IF NOT EXISTS store_customers (
  id TEXT PRIMARY KEY,
  store_id TEXT NOT NULL REFERENCES stores(id) ON DELETE CASCADE,
  user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  name TEXT NOT NULL CHECK(length(name) BETWEEN 1 AND 160),
  email TEXT NOT NULL COLLATE NOCASE,
  phone TEXT,
  country TEXT,
  city TEXT,
  orders_count INTEGER NOT NULL DEFAULT 0 CHECK(orders_count >= 0),
  total_spent_minor INTEGER NOT NULL DEFAULT 0 CHECK(total_spent_minor >= 0),
  last_order_at TEXT,
  revision INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  UNIQUE(store_id,email)
);
CREATE INDEX IF NOT EXISTS idx_store_customers_store_updated
  ON store_customers(store_id,updated_at DESC);
