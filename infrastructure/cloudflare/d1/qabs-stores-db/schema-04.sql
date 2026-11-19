CREATE TABLE qs_shopify_events (
 shop TEXT NOT NULL, event_id TEXT NOT NULL, topic TEXT NOT NULL, payload_hash TEXT NOT NULL,
 resource_gid TEXT, state TEXT NOT NULL CHECK(state IN ('pending','processed')), created_at TEXT NOT NULL, processed_at TEXT,
 PRIMARY KEY(shop,event_id)
);

CREATE TABLE qs_shopify_integration (
 id INTEGER PRIMARY KEY CHECK(id=1), enabled INTEGER NOT NULL DEFAULT 0 CHECK(enabled IN(0,1)),
 configured_by TEXT REFERENCES qs_users(id), configured_at TEXT
);

CREATE TABLE qs_shopify_invoices (
 id TEXT PRIMARY KEY, quote_id TEXT NOT NULL UNIQUE REFERENCES qs_shopify_quotes(id),
 owner_id TEXT NOT NULL REFERENCES qs_users(id), draft_gid TEXT UNIQUE, order_gid TEXT UNIQUE, invoice_url TEXT,
 state TEXT NOT NULL CHECK(state IN ('creating','ready','needs_review','paid','partially_refunded','refunded','cancelled','requires_attention')),
 reconcile_version INTEGER NOT NULL DEFAULT 0, reason TEXT, created_at TEXT NOT NULL, updated_at TEXT NOT NULL, verified_at TEXT
);

CREATE TABLE qs_shopify_quotes (
 id TEXT PRIMARY KEY, request_id TEXT NOT NULL UNIQUE REFERENCES qs_service_requests(id),
 owner_id TEXT NOT NULL REFERENCES qs_users(id), product_key TEXT NOT NULL CHECK(product_key IN ('basic','complete')),
 variant_gid TEXT NOT NULL, amount_cents INTEGER NOT NULL CHECK(amount_cents>0), currency TEXT NOT NULL CHECK(currency='USD'),
 scope TEXT NOT NULL, delivery_days INTEGER NOT NULL CHECK(delivery_days BETWEEN 1 AND 365), terms TEXT NOT NULL,
 approved_by TEXT NOT NULL REFERENCES qs_users(id), approved_at TEXT NOT NULL, accepted_at TEXT, expires_at TEXT NOT NULL
);

CREATE TABLE qs_sku_registry(store_id TEXT NOT NULL REFERENCES qs_stores(id),sku TEXT NOT NULL COLLATE NOCASE,product_id TEXT NOT NULL REFERENCES qs_products(id),PRIMARY KEY(store_id,sku));

CREATE TABLE qs_store_onboarding(store_id TEXT PRIMARY KEY REFERENCES qs_stores(id),logo_key TEXT,preview_confirmed_at TEXT,review_requested_at TEXT,updated_at TEXT NOT NULL);

CREATE TABLE qs_store_package_preferences (
 request_id TEXT PRIMARY KEY REFERENCES qs_service_requests(id),
 product_key TEXT NOT NULL CHECK(product_key IN ('basic','complete')),
 revision INTEGER NOT NULL CHECK(revision>0), created_at TEXT NOT NULL, updated_at TEXT NOT NULL
);

CREATE TABLE qs_store_service_briefs(request_id TEXT PRIMARY KEY REFERENCES qs_service_requests(id),brief_json TEXT NOT NULL,revision INTEGER NOT NULL DEFAULT 1 CHECK(revision>0),updated_at TEXT NOT NULL);

CREATE TABLE qs_store_settings(store_id TEXT PRIMARY KEY REFERENCES qs_stores(id),support_email TEXT NOT NULL DEFAULT '',shipping_policy TEXT NOT NULL DEFAULT '',returns_policy TEXT NOT NULL DEFAULT '',privacy_policy TEXT NOT NULL DEFAULT '',terms_policy TEXT NOT NULL DEFAULT '',shipping_country_codes TEXT NOT NULL DEFAULT '[]',shipping_fee_cents INTEGER NOT NULL DEFAULT 0 CHECK(shipping_fee_cents BETWEEN 0 AND 100000000),updated_at TEXT NOT NULL);

CREATE TABLE qs_stores(id TEXT PRIMARY KEY,owner_id TEXT NOT NULL REFERENCES qs_users(id),slug TEXT NOT NULL UNIQUE,name TEXT NOT NULL,description TEXT NOT NULL DEFAULT '',template TEXT NOT NULL DEFAULT 'classic' CHECK(template IN ('classic','boutique','minimal')),color TEXT NOT NULL DEFAULT '#075b65',plan_id TEXT NOT NULL REFERENCES qs_plans(id),status TEXT NOT NULL DEFAULT 'draft' CHECK(status IN ('draft','active','suspended')),subscription_state TEXT NOT NULL DEFAULT 'not_configured' CHECK(subscription_state IN ('not_configured','pending_review','active','expired')),paid_reference TEXT,expires_at INTEGER,requested_features TEXT NOT NULL DEFAULT '[]',payment_mode TEXT NOT NULL DEFAULT 'none',created_at TEXT NOT NULL,updated_at TEXT NOT NULL,CHECK(subscription_state!='active' OR (paid_reference IS NOT NULL AND expires_at IS NOT NULL)));

CREATE TABLE qs_tickets(id TEXT PRIMARY KEY,user_id TEXT NOT NULL REFERENCES qs_users(id),subject TEXT NOT NULL,message TEXT NOT NULL,reply TEXT NOT NULL DEFAULT '',status TEXT NOT NULL DEFAULT 'open' CHECK(status IN ('open','reviewing','closed')),created_at TEXT NOT NULL);

CREATE TABLE qs_users(id TEXT PRIMARY KEY,email TEXT NOT NULL UNIQUE,created_at TEXT NOT NULL);

CREATE TABLE qs_workspace_sessions (commerce_session_hash TEXT PRIMARY KEY REFERENCES qs_sessions(hash) ON DELETE CASCADE,studio_session_hash TEXT NOT NULL,studio_user_id TEXT NOT NULL REFERENCES qabs_identity_links(studio_user_id) ON DELETE CASCADE,created_at TEXT NOT NULL);