CREATE TABLE ref_audit(id INTEGER PRIMARY KEY AUTOINCREMENT,actor_id TEXT,kind TEXT NOT NULL,target_id TEXT NOT NULL,created_at TEXT NOT NULL);

CREATE TABLE ref_cart(visitor TEXT NOT NULL REFERENCES ref_visitors(hash),variant_id TEXT NOT NULL REFERENCES ref_variants(id),quantity INTEGER NOT NULL CHECK(quantity BETWEEN 1 AND 9),PRIMARY KEY(visitor,variant_id));

CREATE TABLE ref_drafts(id TEXT PRIMARY KEY,visitor TEXT NOT NULL REFERENCES ref_visitors(hash),quote_id TEXT NOT NULL UNIQUE REFERENCES ref_quotes(id),attempt_id TEXT NOT NULL,status TEXT NOT NULL DEFAULT 'draft' CHECK(status IN('draft','reviewed','cancelled')),revision INTEGER NOT NULL DEFAULT 1,lines TEXT NOT NULL,subtotal INTEGER NOT NULL,shipping INTEGER NOT NULL,total INTEGER NOT NULL,created_at TEXT NOT NULL,UNIQUE(visitor,attempt_id));

CREATE TABLE ref_products(id TEXT PRIMARY KEY,slug TEXT NOT NULL UNIQUE,name_ar TEXT NOT NULL,name_en TEXT NOT NULL,description_ar TEXT NOT NULL,description_en TEXT NOT NULL,category TEXT NOT NULL,kind TEXT NOT NULL CHECK(kind IN('physical','digital')),art TEXT NOT NULL,status TEXT NOT NULL DEFAULT 'active' CHECK(status IN('active','draft')),revision INTEGER NOT NULL DEFAULT 1);

CREATE TABLE ref_quotes(id TEXT PRIMARY KEY,visitor TEXT NOT NULL REFERENCES ref_visitors(hash),cart_revision INTEGER NOT NULL,lines TEXT NOT NULL,fingerprint TEXT NOT NULL,subtotal INTEGER NOT NULL,shipping INTEGER NOT NULL,total INTEGER NOT NULL,fulfillment TEXT NOT NULL,expires_at INTEGER NOT NULL,claim TEXT);

CREATE TABLE ref_rate(key TEXT PRIMARY KEY,count INTEGER NOT NULL,expires_at INTEGER NOT NULL);

CREATE TABLE ref_store(id TEXT PRIMARY KEY CHECK(id='reference'),owner_id TEXT,revision INTEGER NOT NULL DEFAULT 1);

CREATE TABLE ref_variants(id TEXT PRIMARY KEY,product_id TEXT NOT NULL REFERENCES ref_products(id),label_ar TEXT NOT NULL,label_en TEXT NOT NULL,price INTEGER NOT NULL CHECK(price BETWEEN 0 AND 10000000),stock INTEGER NOT NULL CHECK(stock BETWEEN 0 AND 9999),revision INTEGER NOT NULL DEFAULT 1);

CREATE TABLE ref_visitors(hash TEXT PRIMARY KEY,csrf TEXT NOT NULL,expires_at INTEGER NOT NULL,revision INTEGER NOT NULL DEFAULT 1,op TEXT);