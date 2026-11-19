CREATE TABLE qabs_identity_links (studio_user_id TEXT PRIMARY KEY,commerce_user_id TEXT NOT NULL UNIQUE REFERENCES qs_users(id),credential_fingerprint TEXT NOT NULL,linked_at TEXT NOT NULL);

CREATE TABLE qs_alert_deliveries(id TEXT PRIMARY KEY,event_id TEXT NOT NULL REFERENCES qs_alert_events(id),channel TEXT NOT NULL CHECK(channel IN ('email','telegram')),state TEXT NOT NULL DEFAULT 'pending' CHECK(state IN ('pending','blocked','sending','accepted','failed')),attempts INTEGER NOT NULL DEFAULT 0,next_attempt_at TEXT NOT NULL,lease_until TEXT,lease_token TEXT,first_attempt_at TEXT,provider_id TEXT,message_json TEXT,generation INTEGER NOT NULL DEFAULT 0,last_error_code TEXT,accepted_at TEXT,updated_at TEXT NOT NULL,UNIQUE(event_id,channel));

CREATE TABLE qs_alert_events(id TEXT PRIMARY KEY,dedupe_key TEXT NOT NULL UNIQUE,kind TEXT NOT NULL,resource_type TEXT NOT NULL,resource_id TEXT NOT NULL,payload_json TEXT NOT NULL DEFAULT '{}',created_at TEXT NOT NULL);

CREATE TABLE qs_audit(id TEXT PRIMARY KEY,actor_id TEXT NOT NULL REFERENCES qs_users(id),store_id TEXT,action TEXT NOT NULL,created_at TEXT NOT NULL);

CREATE TABLE qs_billing_requests(id TEXT PRIMARY KEY,store_id TEXT NOT NULL REFERENCES qs_stores(id),user_id TEXT NOT NULL REFERENCES qs_users(id),plan_id TEXT NOT NULL REFERENCES qs_plans(id),status TEXT NOT NULL DEFAULT 'pending_review',created_at TEXT NOT NULL);

CREATE TABLE qs_buyer_cart (user_id TEXT NOT NULL REFERENCES qs_users(id) ON DELETE CASCADE, product_id TEXT NOT NULL REFERENCES qs_products(id) ON DELETE CASCADE, variant_id TEXT NOT NULL DEFAULT '', quantity INTEGER NOT NULL CHECK(quantity BETWEEN 1 AND 1000), created_at TEXT NOT NULL, updated_at TEXT NOT NULL, PRIMARY KEY(user_id,product_id,variant_id));

CREATE TABLE qs_buyer_favorites (user_id TEXT NOT NULL REFERENCES qs_users(id) ON DELETE CASCADE, product_id TEXT NOT NULL REFERENCES qs_products(id) ON DELETE CASCADE, created_at TEXT NOT NULL, PRIMARY KEY(user_id,product_id));

CREATE TABLE qs_buyer_order_drafts (
 id TEXT PRIMARY KEY,
 buyer_id TEXT NOT NULL REFERENCES qs_users(id),
 store_id TEXT NOT NULL REFERENCES qs_stores(id),
 attempt_id TEXT NOT NULL,
 request_hash TEXT NOT NULL,
 quote_fingerprint TEXT NOT NULL,
 snapshot_json TEXT NOT NULL CHECK(json_valid(snapshot_json)),
 subtotal_cents INTEGER NOT NULL CHECK(subtotal_cents BETWEEN 0 AND 100000000000),
 currency TEXT NOT NULL DEFAULT 'USD' CHECK(currency='USD'),
 state TEXT NOT NULL DEFAULT 'draft' CHECK(state IN ('draft','cancelled')),
 created_at TEXT NOT NULL,
 expires_at INTEGER NOT NULL,
 cancelled_at TEXT,
 UNIQUE(buyer_id,attempt_id)
);

CREATE TABLE qs_cart_activity(id TEXT PRIMARY KEY,group_id TEXT NOT NULL,line_id TEXT,actor_id TEXT,kind TEXT NOT NULL,created_at TEXT NOT NULL);

CREATE TABLE qs_cart_documents(id TEXT PRIMARY KEY,group_id TEXT NOT NULL,line_id TEXT NOT NULL,owner_id TEXT NOT NULL,actor_id TEXT NOT NULL,attempt_id TEXT NOT NULL,object_key TEXT NOT NULL UNIQUE,purpose TEXT NOT NULL CHECK(purpose IN ('intake','delivery')),mime TEXT NOT NULL,bytes INTEGER NOT NULL,sha256 TEXT NOT NULL,state TEXT NOT NULL,created_at TEXT NOT NULL,updated_at TEXT NOT NULL,expires_at TEXT NOT NULL,UNIQUE(actor_id,attempt_id));

CREATE TABLE qs_cart_groups(id TEXT PRIMARY KEY,owner_id TEXT NOT NULL REFERENCES qs_users(id),attempt_id TEXT NOT NULL,snapshot TEXT NOT NULL,amount_cents INTEGER NOT NULL CHECK(amount_cents>0),currency TEXT NOT NULL CHECK(currency='USD'),state TEXT NOT NULL DEFAULT 'pending',reason TEXT,bridge_hash TEXT NOT NULL,order_gid TEXT UNIQUE,candidate_gid TEXT,created_at TEXT NOT NULL,expires_at TEXT NOT NULL,verified_at TEXT,updated_at TEXT NOT NULL,UNIQUE(owner_id,attempt_id));

CREATE TABLE qs_cart_lines(id TEXT PRIMARY KEY,group_id TEXT NOT NULL REFERENCES qs_cart_groups(id),handle TEXT NOT NULL,title TEXT NOT NULL,portal TEXT NOT NULL,variant_id TEXT NOT NULL,variant_title TEXT NOT NULL,cents INTEGER NOT NULL,revision INTEGER NOT NULL DEFAULT 0,intake_cipher TEXT,intake_state TEXT NOT NULL DEFAULT 'empty',fulfillment_state TEXT NOT NULL DEFAULT 'awaiting_data',updated_at TEXT NOT NULL,UNIQUE(group_id,handle));

CREATE TABLE qs_catalog_approvals (
 id TEXT PRIMARY KEY, request_id TEXT NOT NULL UNIQUE REFERENCES qs_service_requests(id), owner_id TEXT NOT NULL REFERENCES qs_users(id),
 product_handle TEXT NOT NULL, variant_gid TEXT NOT NULL, amount_cents INTEGER NOT NULL CHECK(amount_cents>0), currency TEXT NOT NULL CHECK(currency='USD'),
 scope TEXT NOT NULL, terms TEXT NOT NULL, delivery_days INTEGER NOT NULL CHECK(delivery_days BETWEEN 1 AND 365),
 approved_by TEXT NOT NULL REFERENCES qs_users(id), approved_at TEXT NOT NULL, accepted_at TEXT, expires_at TEXT NOT NULL
);

CREATE TABLE qs_catalog_categories (id TEXT PRIMARY KEY, slug TEXT NOT NULL UNIQUE CHECK(length(slug) BETWEEN 3 AND 40), name TEXT NOT NULL CHECK(length(name) BETWEEN 1 AND 100), description TEXT NOT NULL DEFAULT '', status TEXT NOT NULL DEFAULT 'active' CHECK(status IN ('active','archived')), created_at TEXT NOT NULL, updated_at TEXT NOT NULL);

CREATE TABLE qs_checkout_intents (
 id TEXT PRIMARY KEY, request_id TEXT NOT NULL UNIQUE REFERENCES qs_service_requests(id), owner_id TEXT NOT NULL REFERENCES qs_users(id), attempt_id TEXT NOT NULL,
 product_handle TEXT NOT NULL, variant_gid TEXT NOT NULL, amount_cents INTEGER NOT NULL CHECK(amount_cents>0), currency TEXT NOT NULL CHECK(currency='USD'),
 candidate_order_gid TEXT, order_gid TEXT UNIQUE, state TEXT NOT NULL CHECK(state IN ('pending','paid','partially_refunded','refunded','cancelled','requires_attention')),
 reason TEXT, revision INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL, expires_at TEXT NOT NULL, updated_at TEXT NOT NULL, verified_at TEXT,
 UNIQUE(owner_id,attempt_id)
);