-- Native product CRUD and catalog fields for the isolated QABS Preview only.
-- Keep the complete initial table definition here so a fresh preview database
-- receives the same schema without relying on conditional ALTER TABLE support.
-- Applied only to qabs-portal-preview-isolated-20261204.
CREATE TABLE IF NOT EXISTS store_products (
  id TEXT PRIMARY KEY,
  store_id TEXT NOT NULL REFERENCES stores(id) ON DELETE CASCADE,
  owner_user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title TEXT NOT NULL CHECK(length(title) BETWEEN 1 AND 180),
  description TEXT NOT NULL DEFAULT '',
  price_cents INTEGER NOT NULL CHECK(price_cents BETWEEN 0 AND 100000000),
  stock INTEGER NOT NULL DEFAULT 0 CHECK(stock BETWEEN 0 AND 1000000),
  currency TEXT NOT NULL DEFAULT 'USD' CHECK(length(currency)=3),
  status TEXT NOT NULL DEFAULT 'draft' CHECK(status IN ('draft','published','archived')),
  revision INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  sku TEXT,
  barcode TEXT,
  category TEXT,
  product_type TEXT NOT NULL DEFAULT 'physical' CHECK(product_type IN ('physical','digital')),
  cost_cents INTEGER,
  warehouse TEXT
);
CREATE INDEX IF NOT EXISTS idx_store_products_owner_store_updated
  ON store_products(owner_user_id,store_id,updated_at DESC);
CREATE UNIQUE INDEX IF NOT EXISTS idx_store_products_store_sku
  ON store_products(store_id,sku) WHERE sku IS NOT NULL AND sku <> '';
