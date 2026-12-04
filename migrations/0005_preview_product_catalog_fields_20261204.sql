-- Extend isolated preview product records with merchant catalog fields.
ALTER TABLE store_products ADD COLUMN sku TEXT;
ALTER TABLE store_products ADD COLUMN barcode TEXT;
ALTER TABLE store_products ADD COLUMN category TEXT;
ALTER TABLE store_products ADD COLUMN product_type TEXT NOT NULL DEFAULT 'physical' CHECK(product_type IN ('physical','digital'));
ALTER TABLE store_products ADD COLUMN cost_cents INTEGER;
ALTER TABLE store_products ADD COLUMN warehouse TEXT;
CREATE UNIQUE INDEX IF NOT EXISTS idx_store_products_store_sku
  ON store_products(store_id,sku) WHERE sku IS NOT NULL AND sku <> '';
