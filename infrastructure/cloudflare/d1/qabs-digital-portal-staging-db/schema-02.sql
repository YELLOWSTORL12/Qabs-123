CREATE TABLE project_store_link_events(id INTEGER PRIMARY KEY AUTOINCREMENT,project_id TEXT NOT NULL REFERENCES projects(id),store_id TEXT NOT NULL,actor_id TEXT NOT NULL REFERENCES users(id),actor_name TEXT NOT NULL,kind TEXT NOT NULL CHECK(kind IN ('linked','unlinked')),created_at TEXT NOT NULL);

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

CREATE TABLE qabs_ai_trial_days (
 day TEXT PRIMARY KEY,
 attempts INTEGER NOT NULL DEFAULT 0 CHECK(attempts BETWEEN 0 AND 20)
);

CREATE TABLE qabs_ai_trial_operations (
 owner_id TEXT NOT NULL REFERENCES qabs_ai_trial_wallets(owner_id) ON DELETE CASCADE,
 attempt_id TEXT NOT NULL,
 nonce TEXT NOT NULL,
 request_hash TEXT NOT NULL,
 tool TEXT NOT NULL CHECK(tool IN ('description','seo','ads','reply')),
 status TEXT NOT NULL CHECK(status IN ('reserved','completed','failed')),
 day TEXT NOT NULL,
 error_code TEXT,
 created_at TEXT NOT NULL,
 updated_at TEXT NOT NULL,
 PRIMARY KEY(owner_id,attempt_id)
);

CREATE TABLE qabs_ai_trial_wallets (
 owner_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
 granted INTEGER NOT NULL DEFAULT 10 CHECK(granted = 10),
 remaining INTEGER NOT NULL DEFAULT 10 CHECK(remaining BETWEEN 0 AND 10),
 granted_at TEXT NOT NULL
);

CREATE TABLE qabs_content_versions (
 draft_id TEXT NOT NULL REFERENCES store_drafts(id),revision INTEGER NOT NULL CHECK(revision>0),
 owner_id TEXT NOT NULL REFERENCES users(id),config TEXT NOT NULL,saved_at TEXT NOT NULL,
 PRIMARY KEY(draft_id,revision)
);

CREATE TABLE qabs_project_versions (
 project_id TEXT NOT NULL REFERENCES projects(id), revision INTEGER NOT NULL CHECK(revision>0),
 name TEXT NOT NULL,description TEXT NOT NULL,type TEXT NOT NULL,template_key TEXT NOT NULL,status TEXT NOT NULL,
 actor_id TEXT NOT NULL REFERENCES users(id),saved_at TEXT NOT NULL,
 PRIMARY KEY(project_id,revision)
);

CREATE TABLE qs_events(id INTEGER PRIMARY KEY AUTOINCREMENT,request_id TEXT NOT NULL REFERENCES qs_requests(id),actor_id TEXT NOT NULL REFERENCES users(id),kind TEXT NOT NULL,detail TEXT NOT NULL DEFAULT '',created_at TEXT NOT NULL);

CREATE TABLE qs_files(id TEXT PRIMARY KEY,request_id TEXT NOT NULL REFERENCES qs_requests(id),actor_id TEXT NOT NULL REFERENCES users(id),name TEXT NOT NULL,mime TEXT NOT NULL,bytes INTEGER NOT NULL,sha256 TEXT NOT NULL,content TEXT NOT NULL,created_at TEXT NOT NULL);

CREATE TABLE qs_messages(id TEXT PRIMARY KEY,request_id TEXT NOT NULL REFERENCES qs_requests(id),actor_id TEXT NOT NULL REFERENCES users(id),visibility TEXT NOT NULL CHECK(visibility IN ('client','internal')),kind TEXT NOT NULL CHECK(kind IN ('message','requirement')),body TEXT NOT NULL,created_at TEXT NOT NULL);

CREATE TABLE qs_requests(id TEXT PRIMARY KEY,formation_id TEXT UNIQUE REFERENCES requests(id),workspace_id TEXT NOT NULL REFERENCES project_workspaces(id),owner_id TEXT NOT NULL REFERENCES users(id),service TEXT NOT NULL,title TEXT NOT NULL,payload TEXT NOT NULL,status TEXT NOT NULL DEFAULT 'draft' CHECK(status IN ('draft','under_review','needs_information','quoted','approved','in_progress','delivered','revision_requested','completed','rejected')),revision INTEGER NOT NULL DEFAULT 1,attempt_id TEXT NOT NULL,payload_hash TEXT NOT NULL,quote TEXT,quote_accepted_at TEXT,delivery TEXT NOT NULL DEFAULT '',created_at TEXT NOT NULL,updated_at TEXT NOT NULL,UNIQUE(owner_id,attempt_id));

CREATE TABLE qs_team(workspace_id TEXT NOT NULL REFERENCES project_workspaces(id),user_id TEXT NOT NULL REFERENCES users(id),granted_by TEXT NOT NULL REFERENCES users(id),created_at TEXT NOT NULL,PRIMARY KEY(workspace_id,user_id));

CREATE TABLE rate_limits(key TEXT PRIMARY KEY,window INTEGER NOT NULL,count INTEGER NOT NULL);

CREATE TABLE requests(id TEXT PRIMARY KEY,owner_id TEXT NOT NULL REFERENCES users(id),attempt_id TEXT NOT NULL,entity TEXT NOT NULL CHECK(entity='LLC'),state TEXT NOT NULL,company_name TEXT NOT NULL,alternatives TEXT NOT NULL DEFAULT '',activity TEXT NOT NULL DEFAULT '',status TEXT NOT NULL DEFAULT 'draft' CHECK(status IN ('draft','under_review','needs_information','rejected')),payment_status TEXT NOT NULL DEFAULT 'not_configured' CHECK(payment_status='not_configured'),revision INTEGER NOT NULL DEFAULT 1,last_actor TEXT NOT NULL REFERENCES users(id),created_at TEXT NOT NULL,updated_at TEXT NOT NULL,UNIQUE(owner_id,attempt_id));