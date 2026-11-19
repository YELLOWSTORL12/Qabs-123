CREATE TABLE session_assurance(session_hash TEXT PRIMARY KEY,user_id TEXT NOT NULL,version INTEGER NOT NULL DEFAULT 0,reauth_until INTEGER NOT NULL DEFAULT 0,password_hash TEXT NOT NULL);

CREATE TABLE sessions(hash TEXT PRIMARY KEY,user_id TEXT NOT NULL REFERENCES users(id),csrf TEXT NOT NULL,expires_at INTEGER NOT NULL);

CREATE TABLE store_draft_content(draft_id TEXT PRIMARY KEY REFERENCES store_drafts(id),owner_id TEXT NOT NULL REFERENCES users(id),config TEXT NOT NULL,revision INTEGER NOT NULL DEFAULT 1,updated_at TEXT NOT NULL);

CREATE TABLE store_drafts(id TEXT PRIMARY KEY,owner_id TEXT NOT NULL REFERENCES users(id),attempt_id TEXT NOT NULL,template_key TEXT NOT NULL,name TEXT NOT NULL,payload_hash TEXT NOT NULL,status TEXT NOT NULL DEFAULT 'draft' CHECK(status='draft'),created_at TEXT NOT NULL,UNIQUE(owner_id,attempt_id));

CREATE TABLE users(id TEXT PRIMARY KEY,email TEXT NOT NULL UNIQUE,password_hash TEXT NOT NULL,salt TEXT NOT NULL,iterations INTEGER NOT NULL,role TEXT NOT NULL DEFAULT 'client' CHECK(role IN ('client','admin')),email_verified INTEGER NOT NULL DEFAULT 0,created_at TEXT NOT NULL);