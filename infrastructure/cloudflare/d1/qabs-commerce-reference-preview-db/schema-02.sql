CREATE TABLE project_store_links(project_id TEXT PRIMARY KEY REFERENCES projects(id),studio_owner_id TEXT NOT NULL REFERENCES users(id),store_id TEXT NOT NULL,status TEXT NOT NULL CHECK(status IN ('linked','unlinked')),revision INTEGER NOT NULL DEFAULT 1,created_at TEXT NOT NULL,updated_at TEXT NOT NULL);

CREATE TABLE project_store_profile_events(id INTEGER PRIMARY KEY AUTOINCREMENT,project_id TEXT NOT NULL REFERENCES projects(id),actor_id TEXT NOT NULL REFERENCES users(id),actor_name TEXT NOT NULL,kind TEXT NOT NULL CHECK(kind IN ('setup_created','setup_updated')),revision INTEGER NOT NULL,created_at TEXT NOT NULL,UNIQUE(project_id,revision));

CREATE TABLE project_store_profiles(project_id TEXT PRIMARY KEY REFERENCES projects(id),kind TEXT NOT NULL CHECK(kind IN ('physical','digital','mixed')),language TEXT NOT NULL CHECK(language IN ('ar','en')),country TEXT NOT NULL,currency TEXT NOT NULL,time_zone TEXT NOT NULL,revision INTEGER NOT NULL DEFAULT 1,updated_by TEXT NOT NULL REFERENCES users(id),created_at TEXT NOT NULL,updated_at TEXT NOT NULL);

CREATE TABLE project_team_events(id INTEGER PRIMARY KEY AUTOINCREMENT,workspace_id TEXT NOT NULL REFERENCES project_workspaces(id),actor_id TEXT REFERENCES users(id),target_user_id TEXT REFERENCES users(id),invite_id TEXT,kind TEXT NOT NULL,old_role TEXT,new_role TEXT,created_at TEXT NOT NULL);

CREATE TABLE project_team_invites(
 id TEXT PRIMARY KEY,workspace_id TEXT NOT NULL REFERENCES project_workspaces(id),email TEXT NOT NULL,
 role TEXT NOT NULL CHECK(role IN ('admin','editor','viewer')),token_hash TEXT NOT NULL UNIQUE,
 status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','accepted','revoked')),
 revision INTEGER NOT NULL DEFAULT 1,created_by TEXT NOT NULL REFERENCES users(id),created_at TEXT NOT NULL,
 expires_at TEXT NOT NULL,accepted_by TEXT REFERENCES users(id),accept_op TEXT,updated_by TEXT REFERENCES users(id),updated_at TEXT NOT NULL,
 attempt_id TEXT NOT NULL,UNIQUE(created_by,attempt_id));

CREATE TABLE project_workspaces(id TEXT PRIMARY KEY,personal_owner_id TEXT NOT NULL UNIQUE REFERENCES users(id),name TEXT NOT NULL,created_at TEXT NOT NULL);

CREATE TABLE projects(id TEXT PRIMARY KEY,workspace_id TEXT NOT NULL REFERENCES project_workspaces(id),owner_id TEXT NOT NULL REFERENCES users(id),attempt_id TEXT NOT NULL,payload_hash TEXT NOT NULL,name TEXT NOT NULL,description TEXT NOT NULL DEFAULT '',type TEXT NOT NULL,template_key TEXT NOT NULL,editor_draft_id TEXT UNIQUE REFERENCES store_drafts(id),status TEXT NOT NULL DEFAULT 'active' CHECK(status IN ('active','archived')),revision INTEGER NOT NULL DEFAULT 1,last_actor TEXT NOT NULL REFERENCES users(id),last_operation TEXT NOT NULL,created_at TEXT NOT NULL,updated_at TEXT NOT NULL,archived_at TEXT,FOREIGN KEY(workspace_id,owner_id) REFERENCES project_memberships(workspace_id,user_id),UNIQUE(owner_id,attempt_id));

CREATE TABLE qs_events(id INTEGER PRIMARY KEY AUTOINCREMENT,request_id TEXT NOT NULL REFERENCES qs_requests(id),actor_id TEXT NOT NULL REFERENCES users(id),kind TEXT NOT NULL,detail TEXT NOT NULL DEFAULT '',created_at TEXT NOT NULL);

CREATE TABLE qs_files(id TEXT PRIMARY KEY,request_id TEXT NOT NULL REFERENCES qs_requests(id),actor_id TEXT NOT NULL REFERENCES users(id),name TEXT NOT NULL,mime TEXT NOT NULL,bytes INTEGER NOT NULL,sha256 TEXT NOT NULL,content TEXT NOT NULL,created_at TEXT NOT NULL);

CREATE TABLE qs_messages(id TEXT PRIMARY KEY,request_id TEXT NOT NULL REFERENCES qs_requests(id),actor_id TEXT NOT NULL REFERENCES users(id),visibility TEXT NOT NULL CHECK(visibility IN ('client','internal')),kind TEXT NOT NULL CHECK(kind IN ('message','requirement')),body TEXT NOT NULL,created_at TEXT NOT NULL);

CREATE TABLE qs_requests(id TEXT PRIMARY KEY,formation_id TEXT UNIQUE REFERENCES requests(id),workspace_id TEXT NOT NULL REFERENCES project_workspaces(id),owner_id TEXT NOT NULL REFERENCES users(id),service TEXT NOT NULL,title TEXT NOT NULL,payload TEXT NOT NULL,status TEXT NOT NULL DEFAULT 'draft' CHECK(status IN ('draft','under_review','needs_information','quoted','approved','in_progress','delivered','revision_requested','completed','rejected')),revision INTEGER NOT NULL DEFAULT 1,attempt_id TEXT NOT NULL,payload_hash TEXT NOT NULL,quote TEXT,quote_accepted_at TEXT,delivery TEXT NOT NULL DEFAULT '',created_at TEXT NOT NULL,updated_at TEXT NOT NULL,UNIQUE(owner_id,attempt_id));

CREATE TABLE qs_team(workspace_id TEXT NOT NULL REFERENCES project_workspaces(id),user_id TEXT NOT NULL REFERENCES users(id),granted_by TEXT NOT NULL REFERENCES users(id),created_at TEXT NOT NULL,PRIMARY KEY(workspace_id,user_id));

CREATE TABLE rate_limits(key TEXT PRIMARY KEY,window INTEGER NOT NULL,count INTEGER NOT NULL);

CREATE TABLE ref_audit(id INTEGER PRIMARY KEY AUTOINCREMENT,actor_id TEXT REFERENCES users(id),kind TEXT NOT NULL,target_id TEXT NOT NULL,created_at TEXT NOT NULL);

CREATE TABLE ref_cart(visitor TEXT NOT NULL REFERENCES ref_visitors(hash),variant_id TEXT NOT NULL REFERENCES ref_variants(id),quantity INTEGER NOT NULL CHECK(quantity BETWEEN 1 AND 9),PRIMARY KEY(visitor,variant_id));

CREATE TABLE ref_drafts(id TEXT PRIMARY KEY,visitor TEXT NOT NULL REFERENCES ref_visitors(hash),quote_id TEXT NOT NULL UNIQUE REFERENCES ref_quotes(id),attempt_id TEXT NOT NULL,status TEXT NOT NULL DEFAULT 'draft' CHECK(status IN('draft','reviewed','cancelled')),revision INTEGER NOT NULL DEFAULT 1,lines TEXT NOT NULL,subtotal INTEGER NOT NULL,shipping INTEGER NOT NULL,total INTEGER NOT NULL,created_at TEXT NOT NULL,UNIQUE(visitor,attempt_id));

CREATE TABLE ref_products(id TEXT PRIMARY KEY,slug TEXT NOT NULL UNIQUE,name_ar TEXT NOT NULL,name_en TEXT NOT NULL,description_ar TEXT NOT NULL,description_en TEXT NOT NULL,category TEXT NOT NULL,kind TEXT NOT NULL CHECK(kind IN('physical','digital')),art TEXT NOT NULL,status TEXT NOT NULL DEFAULT 'active' CHECK(status IN('active','draft')),revision INTEGER NOT NULL DEFAULT 1);

CREATE TABLE ref_quotes(id TEXT PRIMARY KEY,visitor TEXT NOT NULL REFERENCES ref_visitors(hash),cart_revision INTEGER NOT NULL,lines TEXT NOT NULL,fingerprint TEXT NOT NULL,subtotal INTEGER NOT NULL,shipping INTEGER NOT NULL,total INTEGER NOT NULL,fulfillment TEXT NOT NULL,expires_at INTEGER NOT NULL,claim TEXT);

CREATE TABLE ref_store(id TEXT PRIMARY KEY CHECK(id='reference'),owner_id TEXT REFERENCES users(id),revision INTEGER NOT NULL DEFAULT 1);

CREATE TABLE ref_variants(id TEXT PRIMARY KEY,product_id TEXT NOT NULL REFERENCES ref_products(id),label_ar TEXT NOT NULL,label_en TEXT NOT NULL,price INTEGER NOT NULL CHECK(price BETWEEN 0 AND 10000000),stock INTEGER NOT NULL CHECK(stock BETWEEN 0 AND 9999),revision INTEGER NOT NULL DEFAULT 1);