// Store D1 schema contains no replicas of authentication or tenant records.
// Cross-database identity validation belongs to the authenticated caller.
export const STORE_BASE_TABLES = [
  "CREATE TABLE IF NOT EXISTS staging_stores (id TEXT PRIMARY KEY, tenant_id TEXT NOT NULL REFERENCES staging_tenants(id) ON DELETE CASCADE, name TEXT NOT NULL, slug TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'draft', created_at TEXT NOT NULL, UNIQUE (tenant_id, slug))",
  "CREATE INDEX IF NOT EXISTS idx_staging_stores_tenant ON staging_stores(tenant_id)",
  "CREATE TABLE IF NOT EXISTS staging_store_access (store_id TEXT NOT NULL REFERENCES staging_stores(id) ON DELETE CASCADE, tenant_id TEXT NOT NULL REFERENCES staging_tenants(id) ON DELETE CASCADE, user_id TEXT NOT NULL REFERENCES staging_users(id) ON DELETE CASCADE, role TEXT NOT NULL CHECK(role IN ('owner','staff')), created_at TEXT NOT NULL, PRIMARY KEY(store_id, user_id))",
  "CREATE INDEX IF NOT EXISTS idx_staging_store_access_user ON staging_store_access(tenant_id,user_id,store_id)",
  "CREATE TABLE IF NOT EXISTS staging_store_configs (store_id TEXT PRIMARY KEY REFERENCES staging_stores(id) ON DELETE CASCADE, tenant_id TEXT NOT NULL REFERENCES staging_tenants(id) ON DELETE CASCADE, platform TEXT, template_id TEXT, currency TEXT, description TEXT, created_at TEXT NOT NULL, updated_at TEXT NOT NULL)",
  "CREATE TABLE IF NOT EXISTS staging_products (id TEXT PRIMARY KEY, tenant_id TEXT NOT NULL REFERENCES staging_tenants(id) ON DELETE CASCADE, store_id TEXT NOT NULL REFERENCES staging_stores(id) ON DELETE CASCADE, name TEXT NOT NULL, sku TEXT NOT NULL, price_cents INTEGER NOT NULL, stock INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL, updated_at TEXT NOT NULL, UNIQUE (store_id, sku))",
  "CREATE INDEX IF NOT EXISTS idx_staging_products_store ON staging_products(store_id, updated_at DESC)",
  "CREATE TABLE IF NOT EXISTS staging_orders (id TEXT PRIMARY KEY, tenant_id TEXT NOT NULL REFERENCES staging_tenants(id) ON DELETE CASCADE, store_id TEXT NOT NULL REFERENCES staging_stores(id) ON DELETE CASCADE, customer_email TEXT, status TEXT NOT NULL DEFAULT 'pending', total_cents INTEGER NOT NULL, currency TEXT NOT NULL DEFAULT 'USD', payload_json TEXT NOT NULL, created_at TEXT NOT NULL, updated_at TEXT NOT NULL)",
  "CREATE INDEX IF NOT EXISTS idx_staging_orders_store ON staging_orders(store_id, created_at DESC)",
  "CREATE TABLE IF NOT EXISTS staging_audit_events (id TEXT PRIMARY KEY, tenant_id TEXT, actor_id TEXT, action TEXT NOT NULL, resource_type TEXT NOT NULL, resource_id TEXT, metadata_json TEXT NOT NULL, created_at TEXT NOT NULL)"
];

export const NATIVE_TABLES = [
  "CREATE TABLE IF NOT EXISTS staging_store_access (store_id TEXT NOT NULL REFERENCES staging_stores(id) ON DELETE CASCADE, tenant_id TEXT NOT NULL REFERENCES staging_tenants(id) ON DELETE CASCADE, user_id TEXT NOT NULL REFERENCES staging_users(id) ON DELETE CASCADE, role TEXT NOT NULL CHECK(role IN ('owner','staff')), created_at TEXT NOT NULL, PRIMARY KEY(store_id,user_id))",
  "CREATE TABLE IF NOT EXISTS native_store_products (id TEXT PRIMARY KEY, tenant_id TEXT NOT NULL REFERENCES staging_tenants(id) ON DELETE CASCADE, store_id TEXT NOT NULL REFERENCES staging_stores(id) ON DELETE CASCADE, title TEXT NOT NULL, description TEXT NOT NULL DEFAULT '', status TEXT NOT NULL DEFAULT 'draft' CHECK(status IN ('draft','active','archived')), revision INTEGER NOT NULL DEFAULT 1, created_at TEXT NOT NULL, updated_at TEXT NOT NULL)",
  "CREATE INDEX IF NOT EXISTS idx_native_products_store ON native_store_products(tenant_id,store_id,updated_at DESC)",
  "CREATE TABLE IF NOT EXISTS native_store_variants (id TEXT PRIMARY KEY, tenant_id TEXT NOT NULL REFERENCES staging_tenants(id) ON DELETE CASCADE, store_id TEXT NOT NULL REFERENCES staging_stores(id) ON DELETE CASCADE, product_id TEXT NOT NULL REFERENCES native_store_products(id) ON DELETE CASCADE, sku TEXT NOT NULL, price_cents INTEGER NOT NULL CHECK(price_cents>=0), currency TEXT NOT NULL CHECK(length(currency)=3), revision INTEGER NOT NULL DEFAULT 1, created_at TEXT NOT NULL, updated_at TEXT NOT NULL, UNIQUE(store_id,sku))",
  "CREATE INDEX IF NOT EXISTS idx_native_variants_product ON native_store_variants(tenant_id,store_id,product_id)",
  "CREATE TABLE IF NOT EXISTS native_store_media (id TEXT PRIMARY KEY, tenant_id TEXT NOT NULL REFERENCES staging_tenants(id) ON DELETE CASCADE, store_id TEXT NOT NULL REFERENCES staging_stores(id) ON DELETE CASCADE, product_id TEXT NOT NULL REFERENCES native_store_products(id) ON DELETE CASCADE, object_key TEXT NOT NULL, alt_text TEXT NOT NULL DEFAULT '', created_at TEXT NOT NULL)",
  "CREATE TABLE IF NOT EXISTS native_inventory_locations (id TEXT PRIMARY KEY, tenant_id TEXT NOT NULL REFERENCES staging_tenants(id) ON DELETE CASCADE, store_id TEXT NOT NULL REFERENCES staging_stores(id) ON DELETE CASCADE, name TEXT NOT NULL, created_at TEXT NOT NULL, UNIQUE(store_id,name))",
  "CREATE TABLE IF NOT EXISTS native_inventory_levels (tenant_id TEXT NOT NULL REFERENCES staging_tenants(id) ON DELETE CASCADE, store_id TEXT NOT NULL REFERENCES staging_stores(id) ON DELETE CASCADE, location_id TEXT NOT NULL REFERENCES native_inventory_locations(id) ON DELETE CASCADE, variant_id TEXT NOT NULL REFERENCES native_store_variants(id) ON DELETE CASCADE, quantity INTEGER NOT NULL DEFAULT 0 CHECK(quantity>=0), revision INTEGER NOT NULL DEFAULT 1, updated_at TEXT NOT NULL, PRIMARY KEY(location_id,variant_id))",
  "CREATE TABLE IF NOT EXISTS native_store_customers (id TEXT PRIMARY KEY, tenant_id TEXT NOT NULL REFERENCES staging_tenants(id) ON DELETE CASCADE, store_id TEXT NOT NULL REFERENCES staging_stores(id) ON DELETE CASCADE, email TEXT NOT NULL, name TEXT NOT NULL DEFAULT '', created_at TEXT NOT NULL, updated_at TEXT NOT NULL, UNIQUE(store_id,email))",
  "CREATE INDEX IF NOT EXISTS idx_native_customers_store ON native_store_customers(tenant_id,store_id,created_at DESC)",
  "CREATE TABLE IF NOT EXISTS native_store_orders (id TEXT PRIMARY KEY, tenant_id TEXT NOT NULL REFERENCES staging_tenants(id) ON DELETE CASCADE, store_id TEXT NOT NULL REFERENCES staging_stores(id) ON DELETE CASCADE, customer_id TEXT REFERENCES native_store_customers(id) ON DELETE SET NULL, status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','processing','fulfilled','cancelled')), payment_status TEXT NOT NULL DEFAULT 'unpaid' CHECK(payment_status IN ('unpaid','not_applicable')), total_cents INTEGER NOT NULL CHECK(total_cents>=0), currency TEXT NOT NULL CHECK(length(currency)=3), revision INTEGER NOT NULL DEFAULT 1, created_at TEXT NOT NULL, updated_at TEXT NOT NULL)",
  "CREATE INDEX IF NOT EXISTS idx_native_orders_store ON native_store_orders(tenant_id,store_id,created_at DESC)",
  "CREATE TABLE IF NOT EXISTS native_store_order_items (id TEXT PRIMARY KEY, tenant_id TEXT NOT NULL REFERENCES staging_tenants(id) ON DELETE CASCADE, store_id TEXT NOT NULL REFERENCES staging_stores(id) ON DELETE CASCADE, order_id TEXT NOT NULL REFERENCES native_store_orders(id) ON DELETE CASCADE, variant_id TEXT REFERENCES native_store_variants(id) ON DELETE SET NULL, title_snapshot TEXT NOT NULL, quantity INTEGER NOT NULL CHECK(quantity>0), unit_price_cents INTEGER NOT NULL CHECK(unit_price_cents>=0))",
  "CREATE TABLE IF NOT EXISTS native_fulfillments (id TEXT PRIMARY KEY, tenant_id TEXT NOT NULL REFERENCES staging_tenants(id) ON DELETE CASCADE, store_id TEXT NOT NULL REFERENCES staging_stores(id) ON DELETE CASCADE, order_id TEXT NOT NULL REFERENCES native_store_orders(id) ON DELETE CASCADE, status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','in_transit','delivered','cancelled')), tracking_ref TEXT, revision INTEGER NOT NULL DEFAULT 1, created_at TEXT NOT NULL, updated_at TEXT NOT NULL)",
  "CREATE TABLE IF NOT EXISTS native_store_audit_events (id TEXT PRIMARY KEY, tenant_id TEXT NOT NULL REFERENCES staging_tenants(id) ON DELETE CASCADE, store_id TEXT NOT NULL REFERENCES staging_stores(id) ON DELETE CASCADE, actor_id TEXT NOT NULL REFERENCES staging_users(id) ON DELETE RESTRICT, action TEXT NOT NULL, resource_type TEXT NOT NULL, resource_id TEXT, metadata_json TEXT NOT NULL, created_at TEXT NOT NULL)",
  "CREATE INDEX IF NOT EXISTS idx_native_audit_store ON native_store_audit_events(tenant_id,store_id,created_at DESC)",
  "CREATE TABLE IF NOT EXISTS native_store_idempotency (tenant_id TEXT NOT NULL REFERENCES staging_tenants(id) ON DELETE CASCADE, key TEXT NOT NULL, operation TEXT NOT NULL, response_json TEXT NOT NULL, created_at TEXT NOT NULL, PRIMARY KEY(tenant_id,key))"
];

export function standaloneStoreSchema() {
  return [...STORE_BASE_TABLES, ...NATIVE_TABLES].map(sql => sql
    .replaceAll(' REFERENCES staging_tenants(id) ON DELETE CASCADE', '')
    .replaceAll(' REFERENCES staging_users(id) ON DELETE CASCADE', '')
    .replaceAll(' REFERENCES staging_users(id) ON DELETE RESTRICT', ''));
}
export async function ensureStandaloneStoreSchema(db) {
  for (const sql of standaloneStoreSchema()) await db.prepare(sql).run();
}
// user and tenantId must come from server-side session and membership validation.
// A revoked or missing store_staff role invalidates all staff store grants.
export async function standaloneVisibleStore(db, tenantId, storeId, user) {
  const staff = Array.isArray(user?.roles) && user.roles.includes('store_staff') ? 1 : 0;
  if (!tenantId || !storeId || !user?.id) return null;
  return db.prepare("SELECT s.id,s.tenant_id,s.name,s.slug,s.status,s.created_at FROM staging_stores s WHERE s.id=?1 AND s.tenant_id=?2 AND EXISTS (SELECT 1 FROM staging_store_access a WHERE a.store_id=s.id AND a.tenant_id=s.tenant_id AND a.user_id=?3 AND (a.role='owner' OR (a.role='staff' AND ?4=1)))").bind(storeId,tenantId,user.id,staff).first();
}
