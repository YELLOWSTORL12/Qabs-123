-- 0000_portal_base.sql
-- Authoritative base schema for the qabs-digital-portal-staging Worker.
-- Reconstructed verbatim from the live staging database (qabs-digital-portal-staging-db,
-- D1 uuid cb88d911-8b7f-45d3-b361-37d88f402333) on 2026-12-04, excluding Cloudflare-internal
-- tables (_cf_KV, d1_migrations, sqlite_sequence) and the store_draft_lifecycle objects that
-- 0001_store_draft_lifecycle.sql already owns.
--
-- Idempotent (IF NOT EXISTS): applying to a database that already has these objects is a no-op,
-- so it never drops or rewrites existing tables or data. Apply ONLY to an isolated preview/test
-- database -- never to production (qabs-studio-production / 3720ee86).
PRAGMA foreign_keys = ON;

-- ===== Tables =====

CREATE TABLE IF NOT EXISTS users(id TEXT PRIMARY KEY,email TEXT NOT NULL UNIQUE,password_hash TEXT NOT NULL,salt TEXT NOT NULL,iterations INTEGER NOT NULL,role TEXT NOT NULL DEFAULT 'client' CHECK(role IN ('client','admin')),email_verified INTEGER NOT NULL DEFAULT 0,created_at TEXT NOT NULL);

CREATE TABLE IF NOT EXISTS account_email_changes (
 id TEXT PRIMARY KEY,user_id TEXT NOT NULL REFERENCES users(id),session_hash TEXT NOT NULL,
 old_email TEXT NOT NULL,new_email TEXT NOT NULL,password_hash TEXT NOT NULL,mfa_version INTEGER NOT NULL,
 proof_hash TEXT NOT NULL,created_at INTEGER NOT NULL,expires_at INTEGER NOT NULL,
 attempts INTEGER NOT NULL DEFAULT 0,status TEXT NOT NULL CHECK(status IN ('sending','sent','complete')),claim TEXT
);

CREATE TABLE IF NOT EXISTS account_mfa(user_id TEXT PRIMARY KEY REFERENCES users(id),enabled INTEGER NOT NULL DEFAULT 0 CHECK(enabled IN(0,1)),version INTEGER NOT NULL DEFAULT 0,secret TEXT,iv TEXT,last_step INTEGER NOT NULL DEFAULT -1,last_claim TEXT,updated_at INTEGER NOT NULL);

CREATE TABLE IF NOT EXISTS account_notifications (user_id TEXT PRIMARY KEY REFERENCES users(id),service_updates INTEGER NOT NULL DEFAULT 1 CHECK(service_updates IN (0,1)),support_replies INTEGER NOT NULL DEFAULT 1 CHECK(support_replies IN (0,1)),revision INTEGER NOT NULL DEFAULT 1,updated_at TEXT NOT NULL);

CREATE TABLE IF NOT EXISTS account_settings (user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE, profile_json TEXT NOT NULL, preferences_json TEXT NOT NULL, revision INTEGER NOT NULL DEFAULT 1 CHECK(revision>=1), updated_at TEXT NOT NULL);

CREATE TABLE IF NOT EXISTS account_ticket_posts (id TEXT PRIMARY KEY,ticket_id TEXT NOT NULL REFERENCES account_tickets(id),actor_id TEXT NOT NULL REFERENCES users(id),attempt_id TEXT NOT NULL,body TEXT NOT NULL,created_at TEXT NOT NULL,UNIQUE(actor_id,attempt_id));

CREATE TABLE IF NOT EXISTS account_tickets (id TEXT PRIMARY KEY,user_id TEXT NOT NULL REFERENCES users(id),attempt_id TEXT NOT NULL,category TEXT NOT NULL CHECK(category IN ('technical','question','suggestion','security','account_deletion')),subject TEXT NOT NULL,body TEXT NOT NULL,status TEXT NOT NULL DEFAULT 'open' CHECK(status IN ('open','closed')),revision INTEGER NOT NULL DEFAULT 1,created_at TEXT NOT NULL,updated_at TEXT NOT NULL,UNIQUE(user_id,attempt_id));

CREATE TABLE IF NOT EXISTS auth_identities(provider TEXT NOT NULL CHECK(provider='google'),subject TEXT NOT NULL,user_id TEXT NOT NULL REFERENCES users(id),created_at TEXT NOT NULL,PRIMARY KEY(provider,subject),UNIQUE(provider,user_id));

CREATE TABLE IF NOT EXISTS email_login_challenges(id TEXT PRIMARY KEY,email TEXT NOT NULL,proof_hash TEXT NOT NULL,browser_hash TEXT NOT NULL,created_at INTEGER NOT NULL,expires_at INTEGER NOT NULL,attempts INTEGER NOT NULL DEFAULT 0,status TEXT NOT NULL CHECK(status IN ('sending','sent')));

CREATE TABLE IF NOT EXISTS events(id INTEGER PRIMARY KEY AUTOINCREMENT,request_id TEXT NOT NULL REFERENCES requests(id),actor_id TEXT NOT NULL REFERENCES users(id),kind TEXT NOT NULL,created_at TEXT NOT NULL);

CREATE TABLE IF NOT EXISTS formation_details(request_id TEXT PRIMARY KEY REFERENCES requests(id),owner_id TEXT NOT NULL REFERENCES users(id),ciphertext TEXT NOT NULL,iv TEXT NOT NULL,revision INTEGER NOT NULL,updated_at TEXT NOT NULL);

CREATE TABLE IF NOT EXISTS formation_documents(id TEXT PRIMARY KEY,request_id TEXT NOT NULL REFERENCES requests(id),owner_id TEXT NOT NULL REFERENCES users(id),owner_index INTEGER NOT NULL,kind TEXT NOT NULL,details_revision INTEGER NOT NULL,mime TEXT NOT NULL,size INTEGER NOT NULL,digest TEXT NOT NULL,object_key TEXT NOT NULL UNIQUE,iv TEXT NOT NULL,status TEXT NOT NULL,created_at TEXT NOT NULL);

CREATE TABLE IF NOT EXISTS formation_selections(request_id TEXT PRIMARY KEY REFERENCES requests(id),payload_hash TEXT NOT NULL,snapshot TEXT NOT NULL,created_at TEXT NOT NULL);

CREATE TABLE IF NOT EXISTS google_auth_challenges(id TEXT PRIMARY KEY,nonce_hash TEXT NOT NULL,csrf_hash TEXT NOT NULL,browser_hash TEXT NOT NULL,expires_at INTEGER NOT NULL,attempts INTEGER NOT NULL DEFAULT 0,user_id TEXT REFERENCES users(id),session_hash TEXT);

CREATE TABLE IF NOT EXISTS messages(id TEXT PRIMARY KEY,request_id TEXT NOT NULL REFERENCES requests(id),actor_id TEXT NOT NULL REFERENCES users(id),visibility TEXT NOT NULL CHECK(visibility IN ('client','internal')),content TEXT NOT NULL,created_at TEXT NOT NULL);

CREATE TABLE IF NOT EXISTS mfa_backups(user_id TEXT NOT NULL REFERENCES users(id),version INTEGER NOT NULL,code_hash TEXT NOT NULL,used_claim TEXT,PRIMARY KEY(user_id,version,code_hash));

CREATE TABLE IF NOT EXISTS mfa_challenges(token_hash TEXT PRIMARY KEY,user_id TEXT NOT NULL REFERENCES users(id),csrf_hash TEXT NOT NULL,version INTEGER NOT NULL,password_hash TEXT NOT NULL,expires_at INTEGER NOT NULL,attempts INTEGER NOT NULL DEFAULT 0,claim TEXT);

CREATE TABLE IF NOT EXISTS mfa_setups(user_id TEXT PRIMARY KEY REFERENCES users(id),id TEXT NOT NULL,session_hash TEXT NOT NULL,password_hash TEXT NOT NULL,secret TEXT NOT NULL,iv TEXT NOT NULL,expires_at INTEGER NOT NULL,attempts INTEGER NOT NULL DEFAULT 0);

CREATE TABLE IF NOT EXISTS password_reset_tokens(token_hash TEXT PRIMARY KEY,user_id TEXT NOT NULL REFERENCES users(id),created_at INTEGER NOT NULL,expires_at INTEGER NOT NULL);

CREATE TABLE IF NOT EXISTS project_events(id INTEGER PRIMARY KEY AUTOINCREMENT,workspace_id TEXT NOT NULL REFERENCES project_workspaces(id),project_id TEXT NOT NULL REFERENCES projects(id),actor_id TEXT NOT NULL REFERENCES users(id),actor_name TEXT NOT NULL,kind TEXT NOT NULL CHECK(kind IN ('created','updated','archived','restored','update_rejected')),result TEXT NOT NULL CHECK(result IN ('success','conflict')),created_at TEXT NOT NULL);

CREATE TABLE IF NOT EXISTS project_memberships(workspace_id TEXT NOT NULL REFERENCES project_workspaces(id),user_id TEXT NOT NULL REFERENCES users(id),display_name TEXT NOT NULL,role TEXT NOT NULL CHECK(role IN ('owner','admin','editor','viewer')),status TEXT NOT NULL DEFAULT 'active' CHECK(status IN ('active','revoked')), team_revision INTEGER NOT NULL DEFAULT 1, team_actor TEXT REFERENCES users(id), team_updated_at TEXT,PRIMARY KEY(workspace_id,user_id));

CREATE TABLE IF NOT EXISTS project_store_link_events(id INTEGER PRIMARY KEY AUTOINCREMENT,project_id TEXT NOT NULL REFERENCES projects(id),store_id TEXT NOT NULL,actor_id TEXT NOT NULL REFERENCES users(id),actor_name TEXT NOT NULL,kind TEXT NOT NULL CHECK(kind IN ('linked','unlinked')),created_at TEXT NOT NULL);

CREATE TABLE IF NOT EXISTS project_store_links(project_id TEXT PRIMARY KEY REFERENCES projects(id),studio_owner_id TEXT NOT NULL REFERENCES users(id),store_id TEXT NOT NULL,status TEXT NOT NULL CHECK(status IN ('linked','unlinked')),revision INTEGER NOT NULL DEFAULT 1,created_at TEXT NOT NULL,updated_at TEXT NOT NULL);

CREATE TABLE IF NOT EXISTS project_store_profile_events(id INTEGER PRIMARY KEY AUTOINCREMENT,project_id TEXT NOT NULL REFERENCES projects(id),actor_id TEXT NOT NULL REFERENCES users(id),actor_name TEXT NOT NULL,kind TEXT NOT NULL CHECK(kind IN ('setup_created','setup_updated')),revision INTEGER NOT NULL,created_at TEXT NOT NULL,UNIQUE(project_id,revision));

CREATE TABLE IF NOT EXISTS project_store_profiles(project_id TEXT PRIMARY KEY REFERENCES projects(id),kind TEXT NOT NULL CHECK(kind IN ('physical','digital','mixed')),language TEXT NOT NULL CHECK(language IN ('ar','en')),country TEXT NOT NULL,currency TEXT NOT NULL,time_zone TEXT NOT NULL,revision INTEGER NOT NULL DEFAULT 1,updated_by TEXT NOT NULL REFERENCES users(id),created_at TEXT NOT NULL,updated_at TEXT NOT NULL);

CREATE TABLE IF NOT EXISTS project_team_events(id INTEGER PRIMARY KEY AUTOINCREMENT,workspace_id TEXT NOT NULL REFERENCES project_workspaces(id),actor_id TEXT REFERENCES users(id),target_user_id TEXT REFERENCES users(id),invite_id TEXT,kind TEXT NOT NULL,old_role TEXT,new_role TEXT,created_at TEXT NOT NULL);

CREATE TABLE IF NOT EXISTS project_team_invites(
 id TEXT PRIMARY KEY,workspace_id TEXT NOT NULL REFERENCES project_workspaces(id),email TEXT NOT NULL,
 role TEXT NOT NULL CHECK(role IN ('admin','editor','viewer')),token_hash TEXT NOT NULL UNIQUE,
 status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','accepted','revoked')),
 revision INTEGER NOT NULL DEFAULT 1,created_by TEXT NOT NULL REFERENCES users(id),created_at TEXT NOT NULL,
 expires_at TEXT NOT NULL,accepted_by TEXT REFERENCES users(id),accept_op TEXT,updated_by TEXT REFERENCES users(id),updated_at TEXT NOT NULL,
 attempt_id TEXT NOT NULL,UNIQUE(created_by,attempt_id));

CREATE TABLE IF NOT EXISTS project_workspaces(id TEXT PRIMARY KEY,personal_owner_id TEXT NOT NULL UNIQUE REFERENCES users(id),name TEXT NOT NULL,created_at TEXT NOT NULL);

CREATE TABLE IF NOT EXISTS projects(id TEXT PRIMARY KEY,workspace_id TEXT NOT NULL REFERENCES project_workspaces(id),owner_id TEXT NOT NULL REFERENCES users(id),attempt_id TEXT NOT NULL,payload_hash TEXT NOT NULL,name TEXT NOT NULL,description TEXT NOT NULL DEFAULT '',type TEXT NOT NULL,template_key TEXT NOT NULL,editor_draft_id TEXT UNIQUE REFERENCES store_drafts(id),status TEXT NOT NULL DEFAULT 'active' CHECK(status IN ('active','archived')),revision INTEGER NOT NULL DEFAULT 1,last_actor TEXT NOT NULL REFERENCES users(id),last_operation TEXT NOT NULL,created_at TEXT NOT NULL,updated_at TEXT NOT NULL,archived_at TEXT,FOREIGN KEY(workspace_id,owner_id) REFERENCES project_memberships(workspace_id,user_id),UNIQUE(owner_id,attempt_id));

CREATE TABLE IF NOT EXISTS qabs_ai_trial_days (
 day TEXT PRIMARY KEY,
 attempts INTEGER NOT NULL DEFAULT 0 CHECK(attempts BETWEEN 0 AND 20)
);

CREATE TABLE IF NOT EXISTS qabs_ai_trial_operations (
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

CREATE TABLE IF NOT EXISTS qabs_ai_trial_wallets (
 owner_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
 granted INTEGER NOT NULL DEFAULT 10 CHECK(granted = 10),
 remaining INTEGER NOT NULL DEFAULT 10 CHECK(remaining BETWEEN 0 AND 10),
 granted_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS qabs_content_versions (
 draft_id TEXT NOT NULL REFERENCES store_drafts(id),revision INTEGER NOT NULL CHECK(revision>0),
 owner_id TEXT NOT NULL REFERENCES users(id),config TEXT NOT NULL,saved_at TEXT NOT NULL,
 PRIMARY KEY(draft_id,revision)
);

CREATE TABLE IF NOT EXISTS qabs_project_versions (
 project_id TEXT NOT NULL REFERENCES projects(id), revision INTEGER NOT NULL CHECK(revision>0),
 name TEXT NOT NULL,description TEXT NOT NULL,type TEXT NOT NULL,template_key TEXT NOT NULL,status TEXT NOT NULL,
 actor_id TEXT NOT NULL REFERENCES users(id),saved_at TEXT NOT NULL,
 PRIMARY KEY(project_id,revision)
);

CREATE TABLE IF NOT EXISTS qs_events(id INTEGER PRIMARY KEY AUTOINCREMENT,request_id TEXT NOT NULL REFERENCES qs_requests(id),actor_id TEXT NOT NULL REFERENCES users(id),kind TEXT NOT NULL,detail TEXT NOT NULL DEFAULT '',created_at TEXT NOT NULL);

CREATE TABLE IF NOT EXISTS qs_files(id TEXT PRIMARY KEY,request_id TEXT NOT NULL REFERENCES qs_requests(id),actor_id TEXT NOT NULL REFERENCES users(id),name TEXT NOT NULL,mime TEXT NOT NULL,bytes INTEGER NOT NULL,sha256 TEXT NOT NULL,content TEXT NOT NULL,created_at TEXT NOT NULL);

CREATE TABLE IF NOT EXISTS qs_messages(id TEXT PRIMARY KEY,request_id TEXT NOT NULL REFERENCES qs_requests(id),actor_id TEXT NOT NULL REFERENCES users(id),visibility TEXT NOT NULL CHECK(visibility IN ('client','internal')),kind TEXT NOT NULL CHECK(kind IN ('message','requirement')),body TEXT NOT NULL,created_at TEXT NOT NULL);

CREATE TABLE IF NOT EXISTS qs_requests(id TEXT PRIMARY KEY,formation_id TEXT UNIQUE REFERENCES requests(id),workspace_id TEXT NOT NULL REFERENCES project_workspaces(id),owner_id TEXT NOT NULL REFERENCES users(id),service TEXT NOT NULL,title TEXT NOT NULL,payload TEXT NOT NULL,status TEXT NOT NULL DEFAULT 'draft' CHECK(status IN ('draft','under_review','needs_information','quoted','approved','in_progress','delivered','revision_requested','completed','rejected')),revision INTEGER NOT NULL DEFAULT 1,attempt_id TEXT NOT NULL,payload_hash TEXT NOT NULL,quote TEXT,quote_accepted_at TEXT,delivery TEXT NOT NULL DEFAULT '',created_at TEXT NOT NULL,updated_at TEXT NOT NULL,UNIQUE(owner_id,attempt_id));

CREATE TABLE IF NOT EXISTS qs_team(workspace_id TEXT NOT NULL REFERENCES project_workspaces(id),user_id TEXT NOT NULL REFERENCES users(id),granted_by TEXT NOT NULL REFERENCES users(id),created_at TEXT NOT NULL,PRIMARY KEY(workspace_id,user_id));

CREATE TABLE IF NOT EXISTS rate_limits(key TEXT PRIMARY KEY,window INTEGER NOT NULL,count INTEGER NOT NULL);

CREATE TABLE IF NOT EXISTS requests(id TEXT PRIMARY KEY,owner_id TEXT NOT NULL REFERENCES users(id),attempt_id TEXT NOT NULL,entity TEXT NOT NULL CHECK(entity='LLC'),state TEXT NOT NULL,company_name TEXT NOT NULL,alternatives TEXT NOT NULL DEFAULT '',activity TEXT NOT NULL DEFAULT '',status TEXT NOT NULL DEFAULT 'draft' CHECK(status IN ('draft','under_review','needs_information','rejected')),payment_status TEXT NOT NULL DEFAULT 'not_configured' CHECK(payment_status='not_configured'),revision INTEGER NOT NULL DEFAULT 1,last_actor TEXT NOT NULL REFERENCES users(id),created_at TEXT NOT NULL,updated_at TEXT NOT NULL,UNIQUE(owner_id,attempt_id));

CREATE TABLE IF NOT EXISTS session_assurance(session_hash TEXT PRIMARY KEY,user_id TEXT NOT NULL,version INTEGER NOT NULL DEFAULT 0,reauth_until INTEGER NOT NULL DEFAULT 0,password_hash TEXT NOT NULL);

CREATE TABLE IF NOT EXISTS sessions(hash TEXT PRIMARY KEY,user_id TEXT NOT NULL REFERENCES users(id),csrf TEXT NOT NULL,expires_at INTEGER NOT NULL);

CREATE TABLE IF NOT EXISTS store_draft_content(draft_id TEXT PRIMARY KEY REFERENCES store_drafts(id),owner_id TEXT NOT NULL REFERENCES users(id),config TEXT NOT NULL,revision INTEGER NOT NULL DEFAULT 1,updated_at TEXT NOT NULL);

CREATE TABLE IF NOT EXISTS store_drafts(id TEXT PRIMARY KEY,owner_id TEXT NOT NULL REFERENCES users(id),attempt_id TEXT NOT NULL,template_key TEXT NOT NULL,name TEXT NOT NULL,payload_hash TEXT NOT NULL,status TEXT NOT NULL DEFAULT 'draft' CHECK(status='draft'),created_at TEXT NOT NULL,UNIQUE(owner_id,attempt_id));



-- ===== Indexes =====

CREATE INDEX IF NOT EXISTS account_email_changes_owner ON account_email_changes(user_id,created_at);

CREATE INDEX IF NOT EXISTS account_ticket_posts_ticket ON account_ticket_posts(ticket_id,created_at);

CREATE INDEX IF NOT EXISTS account_tickets_owner ON account_tickets(user_id,updated_at);

CREATE INDEX IF NOT EXISTS email_login_address ON email_login_challenges(email,created_at);

CREATE INDEX IF NOT EXISTS email_login_expiry ON email_login_challenges(expires_at);

CREATE INDEX IF NOT EXISTS formation_details_owner ON formation_details(owner_id);

CREATE INDEX IF NOT EXISTS formation_documents_owner ON formation_documents(owner_id,request_id);

CREATE INDEX IF NOT EXISTS google_auth_expiry ON google_auth_challenges(expires_at);

CREATE INDEX IF NOT EXISTS mfa_challenges_expiry ON mfa_challenges(expires_at);

CREATE INDEX IF NOT EXISTS password_reset_expiry ON password_reset_tokens(expires_at);

CREATE INDEX IF NOT EXISTS project_events_workspace_list ON project_events(workspace_id,id DESC);

CREATE INDEX IF NOT EXISTS project_store_link_events_project ON project_store_link_events(project_id,id DESC);

CREATE UNIQUE INDEX IF NOT EXISTS project_store_link_unique_active ON project_store_links(store_id) WHERE status='linked';

CREATE INDEX IF NOT EXISTS project_store_profile_events_idx ON project_store_profile_events(project_id,id DESC);

CREATE INDEX IF NOT EXISTS projects_workspace_list ON projects(workspace_id,status,updated_at DESC,id);

CREATE INDEX IF NOT EXISTS qabs_ai_trial_operation_status ON qabs_ai_trial_operations(owner_id,status,created_at);

CREATE INDEX IF NOT EXISTS qs_events_request ON qs_events(request_id,id);

CREATE INDEX IF NOT EXISTS qs_files_request ON qs_files(request_id,created_at);

CREATE INDEX IF NOT EXISTS qs_messages_request ON qs_messages(request_id,created_at);

CREATE INDEX IF NOT EXISTS qs_owner ON qs_requests(owner_id,updated_at DESC);

CREATE INDEX IF NOT EXISTS requests_owner ON requests(owner_id,updated_at);

CREATE INDEX IF NOT EXISTS sessions_user ON sessions(user_id);

CREATE INDEX IF NOT EXISTS store_draft_content_owner ON store_draft_content(owner_id,draft_id);

CREATE INDEX IF NOT EXISTS store_drafts_owner ON store_drafts(owner_id,created_at);

CREATE INDEX IF NOT EXISTS team_event_workspace ON project_team_events(workspace_id,id DESC);

CREATE UNIQUE INDEX IF NOT EXISTS team_invite_one_pending ON project_team_invites(workspace_id,email) WHERE status='pending';

CREATE INDEX IF NOT EXISTS team_invite_workspace ON project_team_invites(workspace_id,created_at DESC,id);

