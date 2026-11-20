-- QABS tenant/store isolation extension.
-- Proposal only: do not apply to any live D1 database without separate approval.
PRAGMA foreign_keys = ON;

-- Composite parent key makes tenant/store ownership enforceable by foreign keys.
CREATE UNIQUE INDEX IF NOT EXISTS uq_stores_tenant_id
  ON stores(tenant_id, id);

-- A user must first belong to the tenant before being granted access to one of its stores.
CREATE TABLE IF NOT EXISTS store_memberships (
  tenant_id TEXT NOT NULL,
  store_id TEXT NOT NULL,
  user_id TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('owner','manager','editor','viewer')),
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('invited','active','suspended','revoked')),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  PRIMARY KEY (store_id, user_id),
  FOREIGN KEY (tenant_id, user_id)
    REFERENCES tenant_memberships(tenant_id, user_id) ON DELETE RESTRICT,
  FOREIGN KEY (tenant_id, store_id)
    REFERENCES stores(tenant_id, id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_store_memberships_tenant_user
  ON store_memberships(tenant_id, user_id, status);
CREATE INDEX IF NOT EXISTS idx_store_memberships_store_role
  ON store_memberships(store_id, role, status);

-- Existing products table has separate tenant/store references. These triggers
-- prevent a valid store ID from being paired with another tenant ID.
CREATE TRIGGER IF NOT EXISTS trg_products_tenant_store_insert
BEFORE INSERT ON products
WHEN NOT EXISTS (
  SELECT 1 FROM stores s
  WHERE s.id = NEW.store_id AND s.tenant_id = NEW.tenant_id
)
BEGIN
  SELECT RAISE(ABORT, 'TENANT_STORE_MISMATCH');
END;

CREATE TRIGGER IF NOT EXISTS trg_products_tenant_store_update
BEFORE UPDATE OF tenant_id, store_id ON products
WHEN NOT EXISTS (
  SELECT 1 FROM stores s
  WHERE s.id = NEW.store_id AND s.tenant_id = NEW.tenant_id
)
BEGIN
  SELECT RAISE(ABORT, 'TENANT_STORE_MISMATCH');
END;

-- Store-owned commerce records carry both tenant_id and store_id.
CREATE TABLE IF NOT EXISTS orders (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL REFERENCES tenants(id) ON DELETE RESTRICT,
  store_id TEXT NOT NULL,
  order_number TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','paid','processing','shipped','delivered','cancelled','refunded')),
  currency TEXT NOT NULL DEFAULT 'USD',
  total_minor INTEGER NOT NULL CHECK (total_minor >= 0),
  customer_email TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  UNIQUE(store_id, order_number),
  FOREIGN KEY (tenant_id, store_id)
    REFERENCES stores(tenant_id, id) ON DELETE RESTRICT
);
CREATE INDEX IF NOT EXISTS idx_orders_tenant_store_created
  ON orders(tenant_id, store_id, created_at);

CREATE TABLE IF NOT EXISTS store_customers (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL REFERENCES tenants(id) ON DELETE RESTRICT,
  store_id TEXT NOT NULL,
  email_normalized TEXT NOT NULL,
  display_name TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  UNIQUE(store_id, email_normalized),
  FOREIGN KEY (tenant_id, store_id)
    REFERENCES stores(tenant_id, id) ON DELETE RESTRICT
);
CREATE INDEX IF NOT EXISTS idx_store_customers_tenant_store
  ON store_customers(tenant_id, store_id);

-- R2 object metadata is tenant/store scoped; object bytes stay private in R2.
CREATE TABLE IF NOT EXISTS store_files (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL REFERENCES tenants(id) ON DELETE RESTRICT,
  store_id TEXT,
  owner_user_id TEXT NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  object_key TEXT NOT NULL UNIQUE,
  content_type TEXT NOT NULL,
  size_bytes INTEGER NOT NULL CHECK (size_bytes >= 0),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  FOREIGN KEY (tenant_id, store_id)
    REFERENCES stores(tenant_id, id) ON DELETE RESTRICT,
  FOREIGN KEY (tenant_id, owner_user_id)
    REFERENCES tenant_memberships(tenant_id, user_id) ON DELETE RESTRICT
);
CREATE INDEX IF NOT EXISTS idx_store_files_tenant_store
  ON store_files(tenant_id, store_id);


-- Tenant ownership is immutable through ordinary product updates. Cross-tenant
-- transfers require a separate, explicitly authorized workflow (not this API).
CREATE TRIGGER IF NOT EXISTS trg_products_tenant_immutable
BEFORE UPDATE OF tenant_id ON products
WHEN NEW.tenant_id <> OLD.tenant_id
BEGIN
  SELECT RAISE(ABORT, 'PRODUCT_TENANT_IMMUTABLE');
END;
