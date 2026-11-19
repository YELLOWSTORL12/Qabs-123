CREATE TABLE qs_plans(id TEXT PRIMARY KEY,title TEXT NOT NULL,product_limit INTEGER NOT NULL CHECK(product_limit BETWEEN 1 AND 5000),price_cents INTEGER CHECK(price_cents>0),cycle TEXT NOT NULL DEFAULT 'month' CHECK(cycle IN ('month','year')),status TEXT NOT NULL DEFAULT 'draft' CHECK(status IN ('draft','approved')));

CREATE TABLE qs_platform_billing_config(id INTEGER PRIMARY KEY CHECK(id=1),enabled INTEGER NOT NULL DEFAULT 0 CHECK(enabled IN(0,1)),version TEXT NOT NULL,updated_at TEXT NOT NULL);

CREATE TABLE qs_platform_billing_holds(store_id TEXT PRIMARY KEY REFERENCES qs_stores(id),intent_id TEXT NOT NULL REFERENCES qs_platform_billing_intents(id),reason TEXT NOT NULL,created_at TEXT NOT NULL);

CREATE TABLE qs_platform_billing_intents(
 id TEXT PRIMARY KEY,owner_id TEXT NOT NULL REFERENCES qs_users(id),store_id TEXT NOT NULL REFERENCES qs_stores(id),attempt_id TEXT NOT NULL,
 plan_id TEXT NOT NULL CHECK(plan_id IN('basic','growth')),amount_cents INTEGER NOT NULL CHECK(amount_cents IN(1900,3900)),currency TEXT NOT NULL DEFAULT 'USD' CHECK(currency='USD'),days INTEGER NOT NULL DEFAULT 30 CHECK(days=30),
 state TEXT NOT NULL CHECK(state IN('creating','ready','needs_review','requires_attention','paid','partially_refunded','refunded','cancelled')),reason TEXT,
 draft_gid TEXT UNIQUE,order_gid TEXT UNIQUE,invoice_url TEXT,reconcile_version INTEGER NOT NULL DEFAULT 0,
 applied_at TEXT,granted_start INTEGER,granted_end INTEGER,actual_total_cents INTEGER,tax_cents INTEGER,
 created_at TEXT NOT NULL,updated_at TEXT NOT NULL,verified_at TEXT,UNIQUE(owner_id,attempt_id),CHECK((plan_id='basic' AND amount_cents=1900)OR(plan_id='growth' AND amount_cents=3900))
);

CREATE TABLE qs_platform_billing_log(id TEXT PRIMARY KEY,intent_id TEXT NOT NULL REFERENCES qs_platform_billing_intents(id),event TEXT NOT NULL,created_at TEXT NOT NULL);

CREATE TABLE qs_product_categories (product_id TEXT PRIMARY KEY REFERENCES qs_products(id) ON DELETE CASCADE, category_id TEXT NOT NULL REFERENCES qs_catalog_categories(id), updated_at TEXT NOT NULL);

CREATE TABLE qs_product_details(product_id TEXT PRIMARY KEY REFERENCES qs_products(id),store_id TEXT NOT NULL REFERENCES qs_stores(id),sku TEXT NOT NULL DEFAULT '',weight_grams INTEGER NOT NULL DEFAULT 0,length_mm INTEGER NOT NULL DEFAULT 0,width_mm INTEGER NOT NULL DEFAULT 0,height_mm INTEGER NOT NULL DEFAULT 0,gallery_json TEXT NOT NULL DEFAULT '[]',variants_json TEXT NOT NULL DEFAULT '[]',seo_title TEXT NOT NULL DEFAULT '',seo_description TEXT NOT NULL DEFAULT '',supplier_cost_cents INTEGER,updated_at TEXT NOT NULL);

CREATE TABLE qs_products(id TEXT PRIMARY KEY,store_id TEXT NOT NULL REFERENCES qs_stores(id),title TEXT NOT NULL,description TEXT NOT NULL DEFAULT '',price_cents INTEGER NOT NULL CHECK(price_cents BETWEEN 0 AND 100000000),currency TEXT NOT NULL DEFAULT 'USD' CHECK(currency='USD'),stock INTEGER NOT NULL DEFAULT 0 CHECK(stock BETWEEN 0 AND 1000000),image_key TEXT,status TEXT NOT NULL DEFAULT 'draft' CHECK(status IN ('draft','published','archived')),created_at TEXT NOT NULL,updated_at TEXT NOT NULL);

CREATE TABLE qs_service_events (
 id TEXT PRIMARY KEY,
 request_id TEXT NOT NULL REFERENCES qs_service_requests(id),
 kind TEXT NOT NULL CHECK(kind IN ('draft_created','review_requested')),
 created_at TEXT NOT NULL
);

CREATE TABLE qs_service_reference_access(id TEXT PRIMARY KEY,reference_id TEXT NOT NULL REFERENCES qs_service_references(id),actor_id TEXT NOT NULL REFERENCES qs_users(id),action TEXT NOT NULL CHECK(action IN ('download','delete')),created_at TEXT NOT NULL);

CREATE TABLE qs_service_reference_activity(id TEXT PRIMARY KEY,reference_id TEXT NOT NULL REFERENCES qs_service_references(id),request_id TEXT NOT NULL REFERENCES qs_service_requests(id),kind TEXT NOT NULL CHECK(kind IN ('added','deleted')),created_at TEXT NOT NULL);

CREATE TABLE qs_service_references(id TEXT PRIMARY KEY,request_id TEXT NOT NULL REFERENCES qs_service_requests(id),owner_id TEXT NOT NULL REFERENCES qs_users(id),attempt_id TEXT NOT NULL,object_key TEXT NOT NULL UNIQUE,filename TEXT NOT NULL,mime TEXT NOT NULL,bytes INTEGER NOT NULL CHECK(bytes BETWEEN 1 AND 3145728),sha256 TEXT NOT NULL,state TEXT NOT NULL CHECK(state IN ('uploading','ready','deleting','deleted','failed')),created_at TEXT NOT NULL,updated_at TEXT NOT NULL,UNIQUE(owner_id,attempt_id));

CREATE TABLE qs_service_requests (
 id TEXT PRIMARY KEY,
 owner_id TEXT NOT NULL REFERENCES qs_users(id),
 portal_slug TEXT NOT NULL,
 selection_json TEXT NOT NULL,
 attempt_id TEXT NOT NULL,
 status TEXT NOT NULL DEFAULT 'draft' CHECK(status IN ('draft','under_review')),
 payment_status TEXT NOT NULL DEFAULT 'unpaid' CHECK(payment_status='unpaid'),
 created_at TEXT NOT NULL,
 updated_at TEXT NOT NULL,
 UNIQUE(owner_id,attempt_id)
);

CREATE TABLE qs_session_security(hash TEXT PRIMARY KEY REFERENCES qs_sessions(hash) ON DELETE CASCADE,auth_method TEXT NOT NULL,email_verified_at INTEGER);

CREATE TABLE qs_sessions(hash TEXT PRIMARY KEY,user_id TEXT NOT NULL REFERENCES qs_users(id),csrf TEXT NOT NULL,expires_at INTEGER NOT NULL);