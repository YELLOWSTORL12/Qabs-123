-- In-memory fixture from PR #218 proposed schema; not a migration.
PRAGMA foreign_keys=ON;
CREATE TABLE users(id TEXT PRIMARY KEY,email TEXT NOT NULL UNIQUE,password_hash TEXT NOT NULL,salt TEXT NOT NULL,iterations INTEGER NOT NULL,role TEXT NOT NULL DEFAULT 'client' CHECK(role IN ('client','admin')),email_verified INTEGER NOT NULL DEFAULT 0,created_at TEXT NOT NULL);

CREATE TABLE sessions(hash TEXT PRIMARY KEY,user_id TEXT NOT NULL REFERENCES users(id),csrf TEXT NOT NULL,expires_at INTEGER NOT NULL);

CREATE TABLE email_login_challenges(id TEXT PRIMARY KEY,email TEXT NOT NULL,proof_hash TEXT NOT NULL,browser_hash TEXT NOT NULL,created_at INTEGER NOT NULL,expires_at INTEGER NOT NULL,attempts INTEGER NOT NULL DEFAULT 0,status TEXT NOT NULL CHECK(status IN ('sending','sent')));

CREATE TABLE google_auth_challenges(id TEXT PRIMARY KEY,nonce_hash TEXT NOT NULL,csrf_hash TEXT NOT NULL,browser_hash TEXT NOT NULL,expires_at INTEGER NOT NULL,attempts INTEGER NOT NULL DEFAULT 0,user_id TEXT REFERENCES users(id),session_hash TEXT);

CREATE TABLE mfa_challenges(token_hash TEXT PRIMARY KEY,user_id TEXT NOT NULL REFERENCES users(id),csrf_hash TEXT NOT NULL,version INTEGER NOT NULL,password_hash TEXT NOT NULL,expires_at INTEGER NOT NULL,attempts INTEGER NOT NULL DEFAULT 0,claim TEXT);

CREATE TABLE mfa_setups(user_id TEXT PRIMARY KEY REFERENCES users(id),id TEXT NOT NULL,session_hash TEXT NOT NULL,password_hash TEXT NOT NULL,secret TEXT NOT NULL,iv TEXT NOT NULL,expires_at INTEGER NOT NULL,attempts INTEGER NOT NULL DEFAULT 0);

CREATE TABLE password_reset_tokens(token_hash TEXT PRIMARY KEY,user_id TEXT NOT NULL REFERENCES users(id),created_at INTEGER NOT NULL,expires_at INTEGER NOT NULL);
