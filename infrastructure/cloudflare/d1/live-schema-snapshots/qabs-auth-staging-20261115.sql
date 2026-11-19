-- Read-only schema snapshot from Cloudflare D1
-- Database: qabs-auth-staging-20261115
-- Database ID: 3c377d25-40c6-423c-8efb-6073e242547f
-- Captured: 2026-11-20
-- Schema only; no table rows or customer data.

-- table: audit_events
CREATE TABLE audit_events (
  id TEXT PRIMARY KEY,
  tenant_id TEXT,
  actor_user_id TEXT,
  action TEXT NOT NULL,
  resource_type TEXT NOT NULL,
  resource_id TEXT,
  outcome TEXT NOT NULL CHECK (outcome IN ('success','denied','failure')),
  request_id TEXT NOT NULL,
  metadata_json TEXT NOT NULL DEFAULT '{}',
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

-- table: auth_action_rate_limits
CREATE TABLE auth_action_rate_limits (
  scope TEXT NOT NULL CHECK (scope IN ('verification_resend','password_reset_request')),
  key_hash TEXT NOT NULL,
  window_started_at INTEGER NOT NULL,
  attempt_count INTEGER NOT NULL CHECK (attempt_count >= 0),
  PRIMARY KEY (scope, key_hash)
);

-- table: auth_action_tokens
CREATE TABLE auth_action_tokens (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  purpose TEXT NOT NULL CHECK (purpose IN ('email_verification','password_reset')),
  token_hash TEXT NOT NULL UNIQUE,
  expires_at TEXT NOT NULL,
  consumed_at TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

-- table: auth_rate_limits
CREATE TABLE auth_rate_limits (
  scope TEXT NOT NULL CHECK (scope IN ('signup','login')),
  key_hash TEXT NOT NULL,
  window_started_at INTEGER NOT NULL,
  attempt_count INTEGER NOT NULL CHECK (attempt_count >= 0),
  PRIMARY KEY (scope, key_hash)
);

-- table: credit_ledger
CREATE TABLE credit_ledger (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL REFERENCES tenants(id),
  idempotency_key TEXT NOT NULL,
  entry_type TEXT NOT NULL CHECK (entry_type IN ('grant','purchase','usage','refund','adjustment','expiry')),
  amount_minor INTEGER NOT NULL CHECK (amount_minor <> 0),
  currency TEXT NOT NULL DEFAULT 'USD',
  reference_type TEXT,
  reference_id TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  UNIQUE(tenant_id, idempotency_key)
);

-- table: orders
CREATE TABLE orders (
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

-- table: platform_role_assignments
CREATE TABLE platform_role_assignments (
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  role TEXT NOT NULL CHECK (role IN (
    'customer','merchant','partner','staff','support_agent',
    'compliance_officer','admin','super_admin'
  )),
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','suspended','revoked')),
  granted_by_user_id TEXT REFERENCES users(id) ON DELETE RESTRICT,
  granted_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  PRIMARY KEY (user_id, role)
);

-- table: products
CREATE TABLE products (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL REFERENCES tenants(id),
  store_id TEXT NOT NULL REFERENCES stores(id),
  sku TEXT,
  title TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','active','archived')),
  price_minor INTEGER NOT NULL CHECK (price_minor >= 0),
  currency TEXT NOT NULL DEFAULT 'USD',
  stock_quantity INTEGER NOT NULL DEFAULT 0 CHECK (stock_quantity >= 0),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  UNIQUE(store_id, sku)
);

-- table: service_requests
CREATE TABLE service_requests (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL REFERENCES tenants(id),
  service_code TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'submitted' CHECK (status IN ('draft','submitted','under_review','needs_information','quote_ready','approved','processing','completed','cancelled','rejected')),
  payload_json TEXT NOT NULL DEFAULT '{}',
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
, idempotency_key TEXT);

-- table: sessions
CREATE TABLE sessions (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id),
  token_hash TEXT NOT NULL UNIQUE,
  expires_at TEXT NOT NULL,
  revoked_at TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

-- table: store_customers
CREATE TABLE store_customers (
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

-- table: store_files
CREATE TABLE store_files (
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

-- table: store_memberships
CREATE TABLE store_memberships (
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

-- table: stores
CREATE TABLE stores (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL REFERENCES tenants(id),
  name TEXT NOT NULL,
  slug TEXT NOT NULL UNIQUE,
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','pending_review','approved','active','paused','rejected')),
  currency TEXT NOT NULL DEFAULT 'USD',
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

-- table: subscriptions
CREATE TABLE subscriptions (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL REFERENCES tenants(id),
  plan_code TEXT NOT NULL,
  billing_cycle TEXT NOT NULL CHECK (billing_cycle IN ('monthly','annual')),
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','trialing','active','past_due','cancelled','expired')),
  current_period_start TEXT,
  current_period_end TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

-- table: tenant_memberships
CREATE TABLE tenant_memberships (
  tenant_id TEXT NOT NULL REFERENCES tenants(id),
  user_id TEXT NOT NULL REFERENCES users(id),
  role TEXT NOT NULL CHECK (role IN ('owner','merchant','staff','support_agent','compliance_officer','admin','super_admin')),
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('invited','active','suspended','revoked')),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  PRIMARY KEY (tenant_id, user_id)
);

-- table: tenants
CREATE TABLE tenants (
  id TEXT PRIMARY KEY,
  display_name TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','active','suspended','closed')),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

-- table: users
CREATE TABLE users (
  id TEXT PRIMARY KEY,
  email_normalized TEXT NOT NULL UNIQUE,
  full_name TEXT NOT NULL,
  password_hash TEXT NOT NULL,
  email_verified_at TEXT,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','active','locked','disabled')),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

-- index: idx_audit_events_tenant
CREATE INDEX idx_audit_events_tenant ON audit_events(tenant_id, created_at);

-- index: idx_auth_action_expiry
CREATE INDEX idx_auth_action_expiry
  ON auth_action_tokens(expires_at) WHERE consumed_at IS NULL;

-- index: idx_auth_action_user_purpose
CREATE INDEX idx_auth_action_user_purpose
  ON auth_action_tokens(user_id, purpose, expires_at);

-- index: idx_credit_ledger_tenant
CREATE INDEX idx_credit_ledger_tenant ON credit_ledger(tenant_id, created_at);

-- index: idx_orders_tenant_store_created
CREATE INDEX idx_orders_tenant_store_created
  ON orders(tenant_id, store_id, created_at);

-- index: idx_platform_roles_role_status
CREATE INDEX idx_platform_roles_role_status
  ON platform_role_assignments(role, status);

-- index: idx_products_tenant_store
CREATE INDEX idx_products_tenant_store ON products(tenant_id, store_id);

-- index: idx_service_requests_tenant
CREATE INDEX idx_service_requests_tenant ON service_requests(tenant_id, created_at);

-- index: idx_sessions_expiry
CREATE INDEX idx_sessions_expiry ON sessions(expires_at);

-- index: idx_sessions_user_expiry
CREATE INDEX idx_sessions_user_expiry ON sessions(user_id, expires_at);

-- index: idx_store_customers_tenant_store
CREATE INDEX idx_store_customers_tenant_store
  ON store_customers(tenant_id, store_id);

-- index: idx_store_files_tenant_store
CREATE INDEX idx_store_files_tenant_store
  ON store_files(tenant_id, store_id);

-- index: idx_store_memberships_store_role
CREATE INDEX idx_store_memberships_store_role
  ON store_memberships(store_id, role, status);

-- index: idx_store_memberships_tenant_user
CREATE INDEX idx_store_memberships_tenant_user
  ON store_memberships(tenant_id, user_id, status);

-- index: idx_stores_tenant
CREATE INDEX idx_stores_tenant ON stores(tenant_id);

-- index: idx_subscriptions_tenant
CREATE INDEX idx_subscriptions_tenant ON subscriptions(tenant_id);

-- index: uq_service_requests_tenant_idempotency
CREATE UNIQUE INDEX uq_service_requests_tenant_idempotency ON service_requests(tenant_id, idempotency_key) WHERE idempotency_key IS NOT NULL;

-- index: uq_stores_tenant_id
CREATE UNIQUE INDEX uq_stores_tenant_id
  ON stores(tenant_id, id);

-- trigger: trg_products_tenant_immutable
CREATE TRIGGER trg_products_tenant_immutable
BEFORE UPDATE OF tenant_id ON products
WHEN NEW.tenant_id <> OLD.tenant_id
BEGIN
  SELECT RAISE(ABORT, 'PRODUCT_TENANT_IMMUTABLE');
END;

-- trigger: trg_products_tenant_store_insert
CREATE TRIGGER trg_products_tenant_store_insert
BEFORE INSERT ON products
WHEN NOT EXISTS (
  SELECT 1 FROM stores s
  WHERE s.id = NEW.store_id AND s.tenant_id = NEW.tenant_id
)
BEGIN
  SELECT RAISE(ABORT, 'TENANT_STORE_MISMATCH');
END;

-- trigger: trg_products_tenant_store_update
CREATE TRIGGER trg_products_tenant_store_update
BEFORE UPDATE OF tenant_id, store_id ON products
WHEN NOT EXISTS (
  SELECT 1 FROM stores s
  WHERE s.id = NEW.store_id AND s.tenant_id = NEW.tenant_id
)
BEGIN
  SELECT RAISE(ABORT, 'TENANT_STORE_MISMATCH');
END;
