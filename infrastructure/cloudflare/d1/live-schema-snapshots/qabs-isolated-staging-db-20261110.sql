-- Read-only schema snapshot from Cloudflare D1
-- Database: qabs-isolated-staging-db-20261110
-- Database ID: bee3d2a1-def7-4e71-857e-3c21e42f809d
-- Captured: 2026-11-20
-- Schema only; no table rows or customer data.

-- table: qabs_staging_backup_probe
CREATE TABLE qabs_staging_backup_probe (id TEXT PRIMARY KEY, value TEXT NOT NULL);

-- table: staging_ai_usage
CREATE TABLE staging_ai_usage (id TEXT PRIMARY KEY, tenant_id TEXT NOT NULL REFERENCES staging_tenants(id) ON DELETE CASCADE, user_id TEXT NOT NULL REFERENCES staging_users(id) ON DELETE RESTRICT, model TEXT NOT NULL, units INTEGER NOT NULL, created_at TEXT NOT NULL);

-- table: staging_audit_events
CREATE TABLE staging_audit_events (id TEXT PRIMARY KEY, tenant_id TEXT, actor_id TEXT, action TEXT NOT NULL, resource_type TEXT NOT NULL, resource_id TEXT, metadata_json TEXT NOT NULL, created_at TEXT NOT NULL);

-- table: staging_auth_rate_limits
CREATE TABLE staging_auth_rate_limits (
  rate_key TEXT PRIMARY KEY,
  window_started_at INTEGER NOT NULL,
  attempts INTEGER NOT NULL
);

-- table: staging_credit_operations
CREATE TABLE staging_credit_operations (
  id TEXT PRIMARY KEY, tenant_id TEXT NOT NULL, user_id TEXT NOT NULL,
  request_key TEXT NOT NULL, kind TEXT NOT NULL, units INTEGER NOT NULL,
  detail TEXT NOT NULL, balance_after INTEGER NOT NULL, created_at TEXT NOT NULL,
  UNIQUE (tenant_id, request_key)
);

-- table: staging_credits
CREATE TABLE staging_credits (tenant_id TEXT PRIMARY KEY REFERENCES staging_tenants(id) ON DELETE CASCADE, balance_units INTEGER NOT NULL DEFAULT 1000, updated_at TEXT NOT NULL);

-- table: staging_documents
CREATE TABLE staging_documents (id TEXT PRIMARY KEY, tenant_id TEXT NOT NULL REFERENCES staging_tenants(id) ON DELETE CASCADE, owner_id TEXT NOT NULL REFERENCES staging_users(id) ON DELETE RESTRICT, object_key TEXT NOT NULL UNIQUE, filename TEXT NOT NULL, content_type TEXT NOT NULL, size_bytes INTEGER NOT NULL, created_at TEXT NOT NULL);

-- table: staging_invoices
CREATE TABLE staging_invoices (id TEXT PRIMARY KEY, tenant_id TEXT NOT NULL REFERENCES staging_tenants(id) ON DELETE CASCADE, amount_cents INTEGER NOT NULL, currency TEXT NOT NULL DEFAULT 'USD', status TEXT NOT NULL DEFAULT 'draft', due_at TEXT, created_at TEXT NOT NULL);

-- table: staging_orders
CREATE TABLE staging_orders (id TEXT PRIMARY KEY, tenant_id TEXT NOT NULL REFERENCES staging_tenants(id) ON DELETE CASCADE, store_id TEXT NOT NULL REFERENCES staging_stores(id) ON DELETE CASCADE, customer_email TEXT, status TEXT NOT NULL DEFAULT 'pending', total_cents INTEGER NOT NULL, currency TEXT NOT NULL DEFAULT 'USD', payload_json TEXT NOT NULL, created_at TEXT NOT NULL, updated_at TEXT NOT NULL);

-- table: staging_products
CREATE TABLE staging_products (id TEXT PRIMARY KEY, tenant_id TEXT NOT NULL REFERENCES staging_tenants(id) ON DELETE CASCADE, store_id TEXT NOT NULL REFERENCES staging_stores(id) ON DELETE CASCADE, name TEXT NOT NULL, sku TEXT NOT NULL, price_cents INTEGER NOT NULL, stock INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL, updated_at TEXT NOT NULL, UNIQUE (store_id, sku));

-- table: staging_request_messages
CREATE TABLE staging_request_messages (id TEXT PRIMARY KEY, request_id TEXT NOT NULL REFERENCES staging_requests(id) ON DELETE CASCADE, tenant_id TEXT NOT NULL REFERENCES staging_tenants(id) ON DELETE CASCADE, author_id TEXT NOT NULL REFERENCES staging_users(id) ON DELETE RESTRICT, body TEXT NOT NULL, created_at TEXT NOT NULL);

-- table: staging_requests
CREATE TABLE staging_requests (id TEXT PRIMARY KEY, tenant_id TEXT NOT NULL REFERENCES staging_tenants(id) ON DELETE CASCADE, created_by TEXT NOT NULL REFERENCES staging_users(id) ON DELETE RESTRICT, kind TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'draft', payload_json TEXT NOT NULL, attempt_id TEXT NOT NULL, created_at TEXT NOT NULL, updated_at TEXT NOT NULL, UNIQUE (tenant_id, attempt_id));

-- table: staging_sessions
CREATE TABLE staging_sessions (
  token_hash TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES staging_users(id) ON DELETE CASCADE,
  expires_at INTEGER NOT NULL,
  created_at TEXT NOT NULL
);

-- table: staging_stores
CREATE TABLE staging_stores (id TEXT PRIMARY KEY, tenant_id TEXT NOT NULL REFERENCES staging_tenants(id) ON DELETE CASCADE, name TEXT NOT NULL, slug TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'draft', created_at TEXT NOT NULL, UNIQUE (tenant_id, slug));

-- table: staging_subscriptions
CREATE TABLE staging_subscriptions (id TEXT PRIMARY KEY, tenant_id TEXT NOT NULL REFERENCES staging_tenants(id) ON DELETE CASCADE, plan TEXT NOT NULL, interval TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'trialing', payment_enabled INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL, updated_at TEXT NOT NULL, UNIQUE (tenant_id));

-- table: staging_tenant_members
CREATE TABLE staging_tenant_members (tenant_id TEXT NOT NULL REFERENCES staging_tenants(id) ON DELETE CASCADE, user_id TEXT NOT NULL REFERENCES staging_users(id) ON DELETE CASCADE, role TEXT NOT NULL DEFAULT 'owner', created_at TEXT NOT NULL, PRIMARY KEY (tenant_id, user_id), UNIQUE (user_id));

-- table: staging_tenants
CREATE TABLE staging_tenants (id TEXT PRIMARY KEY, name TEXT NOT NULL, created_at TEXT NOT NULL);

-- table: staging_users
CREATE TABLE staging_users (
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'customer',
  created_at TEXT NOT NULL
);

-- index: idx_staging_ai_usage_tenant
CREATE INDEX idx_staging_ai_usage_tenant ON staging_ai_usage(tenant_id, created_at DESC);

-- index: idx_staging_audit_tenant_created
CREATE INDEX idx_staging_audit_tenant_created ON staging_audit_events(tenant_id, created_at DESC);

-- index: idx_staging_documents_tenant_created
CREATE INDEX idx_staging_documents_tenant_created ON staging_documents(tenant_id, created_at DESC);

-- index: idx_staging_invoices_tenant
CREATE INDEX idx_staging_invoices_tenant ON staging_invoices(tenant_id, created_at DESC);

-- index: idx_staging_members_user
CREATE INDEX idx_staging_members_user ON staging_tenant_members(user_id);

-- index: idx_staging_messages_request
CREATE INDEX idx_staging_messages_request ON staging_request_messages(request_id, created_at);

-- index: idx_staging_orders_store
CREATE INDEX idx_staging_orders_store ON staging_orders(store_id, created_at DESC);

-- index: idx_staging_products_store
CREATE INDEX idx_staging_products_store ON staging_products(store_id, updated_at DESC);

-- index: idx_staging_requests_tenant_updated
CREATE INDEX idx_staging_requests_tenant_updated ON staging_requests(tenant_id, updated_at DESC);

-- index: idx_staging_sessions_expiry
CREATE INDEX idx_staging_sessions_expiry ON staging_sessions(expires_at);

-- index: idx_staging_stores_tenant
CREATE INDEX idx_staging_stores_tenant ON staging_stores(tenant_id);
