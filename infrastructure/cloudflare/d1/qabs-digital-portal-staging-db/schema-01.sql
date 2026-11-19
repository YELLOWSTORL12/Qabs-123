CREATE TABLE account_email_changes (
 id TEXT PRIMARY KEY,user_id TEXT NOT NULL REFERENCES users(id),session_hash TEXT NOT NULL,
 old_email TEXT NOT NULL,new_email TEXT NOT NULL,password_hash TEXT NOT NULL,mfa_version INTEGER NOT NULL,
 proof_hash TEXT NOT NULL,created_at INTEGER NOT NULL,expires_at INTEGER NOT NULL,
 attempts INTEGER NOT NULL DEFAULT 0,status TEXT NOT NULL CHECK(status IN ('sending','sent','complete')),claim TEXT
);

CREATE TABLE account_mfa(user_id TEXT PRIMARY KEY REFERENCES users(id),enabled INTEGER NOT NULL DEFAULT 0 CHECK(enabled IN(0,1)),version INTEGER NOT NULL DEFAULT 0,secret TEXT,iv TEXT,last_step INTEGER NOT NULL DEFAULT -1,last_claim TEXT,updated_at INTEGER NOT NULL);

CREATE TABLE account_notifications (user_id TEXT PRIMARY KEY REFERENCES users(id),service_updates INTEGER NOT NULL DEFAULT 1 CHECK(service_updates IN (0,1)),support_replies INTEGER NOT NULL DEFAULT 1 CHECK(support_replies IN (0,1)),revision INTEGER NOT NULL DEFAULT 1,updated_at TEXT NOT NULL);

CREATE TABLE account_settings (user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE, profile_json TEXT NOT NULL, preferences_json TEXT NOT NULL, revision INTEGER NOT NULL DEFAULT 1 CHECK(revision>=1), updated_at TEXT NOT NULL);

CREATE TABLE account_ticket_posts (id TEXT PRIMARY KEY,ticket_id TEXT NOT NULL REFERENCES account_tickets(id),actor_id TEXT NOT NULL REFERENCES users(id),attempt_id TEXT NOT NULL,body TEXT NOT NULL,created_at TEXT NOT NULL,UNIQUE(actor_id,attempt_id));

CREATE TABLE account_tickets (id TEXT PRIMARY KEY,user_id TEXT NOT NULL REFERENCES users(id),attempt_id TEXT NOT NULL,category TEXT NOT NULL CHECK(category IN ('technical','question','suggestion','security','account_deletion')),subject TEXT NOT NULL,body TEXT NOT NULL,status TEXT NOT NULL DEFAULT 'open' CHECK(status IN ('open','closed')),revision INTEGER NOT NULL DEFAULT 1,created_at TEXT NOT NULL,updated_at TEXT NOT NULL,UNIQUE(user_id,attempt_id));

CREATE TABLE auth_identities(provider TEXT NOT NULL CHECK(provider='google'),subject TEXT NOT NULL,user_id TEXT NOT NULL REFERENCES users(id),created_at TEXT NOT NULL,PRIMARY KEY(provider,subject),UNIQUE(provider,user_id));

CREATE TABLE email_login_challenges(id TEXT PRIMARY KEY,email TEXT NOT NULL,proof_hash TEXT NOT NULL,browser_hash TEXT NOT NULL,created_at INTEGER NOT NULL,expires_at INTEGER NOT NULL,attempts INTEGER NOT NULL DEFAULT 0,status TEXT NOT NULL CHECK(status IN ('sending','sent')));

CREATE TABLE events(id INTEGER PRIMARY KEY AUTOINCREMENT,request_id TEXT NOT NULL REFERENCES requests(id),actor_id TEXT NOT NULL REFERENCES users(id),kind TEXT NOT NULL,created_at TEXT NOT NULL);

CREATE TABLE formation_details(request_id TEXT PRIMARY KEY REFERENCES requests(id),owner_id TEXT NOT NULL REFERENCES users(id),ciphertext TEXT NOT NULL,iv TEXT NOT NULL,revision INTEGER NOT NULL,updated_at TEXT NOT NULL);

CREATE TABLE formation_documents(id TEXT PRIMARY KEY,request_id TEXT NOT NULL REFERENCES requests(id),owner_id TEXT NOT NULL REFERENCES users(id),owner_index INTEGER NOT NULL,kind TEXT NOT NULL,details_revision INTEGER NOT NULL,mime TEXT NOT NULL,size INTEGER NOT NULL,digest TEXT NOT NULL,object_key TEXT NOT NULL UNIQUE,iv TEXT NOT NULL,status TEXT NOT NULL,created_at TEXT NOT NULL);

CREATE TABLE formation_selections(request_id TEXT PRIMARY KEY REFERENCES requests(id),payload_hash TEXT NOT NULL,snapshot TEXT NOT NULL,created_at TEXT NOT NULL);

CREATE TABLE google_auth_challenges(id TEXT PRIMARY KEY,nonce_hash TEXT NOT NULL,csrf_hash TEXT NOT NULL,browser_hash TEXT NOT NULL,expires_at INTEGER NOT NULL,attempts INTEGER NOT NULL DEFAULT 0,user_id TEXT REFERENCES users(id),session_hash TEXT);

CREATE TABLE messages(id TEXT PRIMARY KEY,request_id TEXT NOT NULL REFERENCES requests(id),actor_id TEXT NOT NULL REFERENCES users(id),visibility TEXT NOT NULL CHECK(visibility IN ('client','internal')),content TEXT NOT NULL,created_at TEXT NOT NULL);

CREATE TABLE mfa_backups(user_id TEXT NOT NULL REFERENCES users(id),version INTEGER NOT NULL,code_hash TEXT NOT NULL,used_claim TEXT,PRIMARY KEY(user_id,version,code_hash));

CREATE TABLE mfa_challenges(token_hash TEXT PRIMARY KEY,user_id TEXT NOT NULL REFERENCES users(id),csrf_hash TEXT NOT NULL,version INTEGER NOT NULL,password_hash TEXT NOT NULL,expires_at INTEGER NOT NULL,attempts INTEGER NOT NULL DEFAULT 0,claim TEXT);

CREATE TABLE mfa_setups(user_id TEXT PRIMARY KEY REFERENCES users(id),id TEXT NOT NULL,session_hash TEXT NOT NULL,password_hash TEXT NOT NULL,secret TEXT NOT NULL,iv TEXT NOT NULL,expires_at INTEGER NOT NULL,attempts INTEGER NOT NULL DEFAULT 0);

CREATE TABLE password_reset_tokens(token_hash TEXT PRIMARY KEY,user_id TEXT NOT NULL REFERENCES users(id),created_at INTEGER NOT NULL,expires_at INTEGER NOT NULL);

CREATE TABLE project_events(id INTEGER PRIMARY KEY AUTOINCREMENT,workspace_id TEXT NOT NULL REFERENCES project_workspaces(id),project_id TEXT NOT NULL REFERENCES projects(id),actor_id TEXT NOT NULL REFERENCES users(id),actor_name TEXT NOT NULL,kind TEXT NOT NULL CHECK(kind IN ('created','updated','archived','restored','update_rejected')),result TEXT NOT NULL CHECK(result IN ('success','conflict')),created_at TEXT NOT NULL);

CREATE TABLE project_memberships(workspace_id TEXT NOT NULL REFERENCES project_workspaces(id),user_id TEXT NOT NULL REFERENCES users(id),display_name TEXT NOT NULL,role TEXT NOT NULL CHECK(role IN ('owner','admin','editor','viewer')),status TEXT NOT NULL DEFAULT 'active' CHECK(status IN ('active','revoked')), team_revision INTEGER NOT NULL DEFAULT 1, team_actor TEXT REFERENCES users(id), team_updated_at TEXT,PRIMARY KEY(workspace_id,user_id));