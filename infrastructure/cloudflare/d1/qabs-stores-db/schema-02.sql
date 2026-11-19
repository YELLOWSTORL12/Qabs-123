CREATE TABLE qs_checkout_transitions (
 intent_id TEXT NOT NULL REFERENCES qs_checkout_intents(id), revision INTEGER NOT NULL, state TEXT NOT NULL, created_at TEXT NOT NULL,
 PRIMARY KEY(intent_id,revision)
);

CREATE TABLE qs_domain_details (  hostname TEXT PRIMARY KEY REFERENCES qs_domains(hostname) ON DELETE CASCADE,  dns_provider TEXT NOT NULL DEFAULT 'other' CHECK(dns_provider IN ('cloudflare','godaddy','namecheap','hostinger','other')),  ownership_verified INTEGER NOT NULL DEFAULT 0 CHECK(ownership_verified IN (0,1)),  checked_at TEXT,  check_error TEXT );

CREATE TABLE qs_domains(hostname TEXT PRIMARY KEY,store_id TEXT NOT NULL REFERENCES qs_stores(id),status TEXT NOT NULL DEFAULT 'pending_configuration' CHECK(status IN ('pending_configuration','pending_verification','active','failed')),proof TEXT NOT NULL,created_at TEXT NOT NULL);

CREATE TABLE qs_feature_requests(id TEXT PRIMARY KEY,store_id TEXT NOT NULL REFERENCES qs_stores(id),kind TEXT NOT NULL CHECK(kind IN ('gateway_own','gateway_assisted','custom_domain','partnership')),state TEXT NOT NULL DEFAULT 'pending_review',created_at TEXT NOT NULL);

CREATE TABLE qs_images(key TEXT PRIMARY KEY,store_id TEXT NOT NULL REFERENCES qs_stores(id),bytes INTEGER NOT NULL CHECK(bytes>0),created_at TEXT NOT NULL);

CREATE TABLE qs_inquiries(id TEXT PRIMARY KEY,store_id TEXT NOT NULL REFERENCES qs_stores(id),buyer_id TEXT NOT NULL REFERENCES qs_users(id),product_id TEXT NOT NULL REFERENCES qs_products(id),quantity INTEGER NOT NULL CHECK(quantity BETWEEN 1 AND 1000),quoted_cents INTEGER NOT NULL CHECK(quoted_cents>=0),status TEXT NOT NULL DEFAULT 'received' CHECK(status IN ('received','reviewing','awaiting_customer','completed','cancelled')),message TEXT NOT NULL DEFAULT '',created_at TEXT NOT NULL,updated_at TEXT NOT NULL);

CREATE TABLE qs_inquiry_variants(inquiry_id TEXT PRIMARY KEY REFERENCES qs_inquiries(id),variant_id TEXT NOT NULL,variant_title TEXT NOT NULL,sku TEXT NOT NULL);

CREATE TABLE qs_integration_requests(id TEXT PRIMARY KEY,store_id TEXT NOT NULL REFERENCES qs_stores(id),provider TEXT NOT NULL,category TEXT NOT NULL CHECK(category IN ('payment','shipping','supplier','operations')),country TEXT NOT NULL,currency TEXT NOT NULL,has_account INTEGER NOT NULL CHECK(has_account IN (0,1)),status TEXT NOT NULL DEFAULT 'pending_review' CHECK(status IN ('pending_review','reviewing','needs_account','unavailable','cancelled')),created_at TEXT NOT NULL);

CREATE TABLE qs_limits(key TEXT PRIMARY KEY,window INTEGER NOT NULL,count INTEGER NOT NULL);

CREATE TABLE qs_magic_tokens(hash TEXT PRIMARY KEY,email TEXT NOT NULL,expires_at INTEGER NOT NULL,used_at INTEGER);

CREATE TABLE qs_notifications(id TEXT PRIMARY KEY,user_id TEXT NOT NULL REFERENCES qs_users(id),store_id TEXT REFERENCES qs_stores(id),type TEXT NOT NULL,resource_id TEXT NOT NULL,title TEXT NOT NULL,message TEXT NOT NULL,read_at TEXT,created_at TEXT NOT NULL);

CREATE TABLE qs_ops_backups(id TEXT PRIMARY KEY,object_key TEXT NOT NULL UNIQUE,state TEXT NOT NULL CHECK(state IN ('creating','verified','failed')),bytes INTEGER,checksum TEXT,created_at TEXT NOT NULL,verified_at TEXT,error_code TEXT);

CREATE TABLE qs_ops_errors(hour TEXT NOT NULL,code INTEGER NOT NULL CHECK(code BETWEEN 500 AND 599),count INTEGER NOT NULL CHECK(count>0),PRIMARY KEY(hour,code));

CREATE TABLE qs_ops_health(id INTEGER PRIMARY KEY CHECK(id=1),checked_at TEXT NOT NULL,summary_json TEXT NOT NULL);

CREATE TABLE qs_password_credentials(user_id TEXT PRIMARY KEY REFERENCES qs_users(id),salt TEXT NOT NULL,hash TEXT NOT NULL,iterations INTEGER NOT NULL,updated_at TEXT NOT NULL);