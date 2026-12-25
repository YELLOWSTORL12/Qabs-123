-- MANUAL LEGACY-ONLY MIGRATION — NOT PART OF THE CANONICAL D1 MIGRATION CHAIN.
-- Preserve for separately audited legacy preview databases only.
-- Do NOT run against databases initialized with migrations/0001_qabs_core.sql:
-- that canonical schema already contains the columns and tables this script adds.
-- Before any manual use, inspect the target schema and take a verified backup.

-- QABS preview auth compatibility migration.
-- Apply only to qabs-portal-preview-isolated-20261204 after snapshot/export.
-- Legacy users and session records are retained; legacy sessions are not trusted as new sessions.

ALTER TABLE users ADD COLUMN display_name TEXT NOT NULL DEFAULT '';
ALTER TABLE users ADD COLUMN business_name TEXT;
ALTER TABLE users ADD COLUMN business_type TEXT NOT NULL DEFAULT 'individual';
ALTER TABLE users ADD COLUMN status TEXT NOT NULL DEFAULT 'active';
ALTER TABLE users ADD COLUMN email_verified_at TEXT;
ALTER TABLE users ADD COLUMN updated_at TEXT;
UPDATE users
SET display_name = CASE
  WHEN display_name = '' THEN COALESCE(NULLIF(substr(email, 1, instr(email, '@') - 1), ''), 'QABS Preview User')
  ELSE display_name
END,
email_verified_at = CASE WHEN email_verified = 1 THEN created_at ELSE NULL END,
  updated_at = created_at,
status = CASE WHEN role = 'disabled' THEN 'suspended' ELSE 'active' END;

CREATE TABLE IF NOT EXISTS roles (
  id TEXT PRIMARY KEY,
  role_key TEXT NOT NULL UNIQUE CHECK (role_key IN ('owner','admin','staff','customer','partner','store_owner','store_staff')),
  label TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS user_roles (
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  role_id TEXT NOT NULL REFERENCES roles(id) ON DELETE CASCADE,
  granted_by TEXT REFERENCES users(id),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  PRIMARY KEY (user_id, role_id)
);
INSERT OR IGNORE INTO roles(id, role_key, label) VALUES
  ('role_owner','owner','Owner'),
  ('role_admin','admin','Administrator'),
  ('role_staff','staff','Staff'),
  ('role_customer','customer','Customer'),
  ('role_partner','partner','Partner'),
  ('role_store_owner','store_owner','Store owner'),
  ('role_store_staff','store_staff','Store staff');
INSERT OR IGNORE INTO user_roles(user_id, role_id)
SELECT id, CASE WHEN role='admin' THEN 'role_admin' ELSE 'role_customer' END FROM users;

CREATE TABLE IF NOT EXISTS audit_events (
  id TEXT PRIMARY KEY,
  actor_user_id TEXT REFERENCES users(id),
  action TEXT NOT NULL,
  resource_type TEXT NOT NULL,
  resource_id TEXT,
  outcome TEXT NOT NULL CHECK (outcome IN ('success','denied','failure')),
  metadata_json TEXT NOT NULL DEFAULT '{}',
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE INDEX IF NOT EXISTS idx_audit_resource_created ON audit_events(resource_type, resource_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_audit_actor_created ON audit_events(actor_user_id, created_at DESC);

CREATE TABLE IF NOT EXISTS auth_rate_limits (
  key_hash TEXT PRIMARY KEY,
  window_started_at INTEGER NOT NULL,
  attempts INTEGER NOT NULL CHECK (attempts >= 0)
);
CREATE INDEX IF NOT EXISTS idx_auth_rate_limits_window ON auth_rate_limits(window_started_at);

ALTER TABLE sessions RENAME TO sessions_legacy_20261204;
CREATE TABLE sessions (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash TEXT NOT NULL UNIQUE,
  csrf_token TEXT NOT NULL,
  expires_at TEXT NOT NULL,
  revoked_at TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  last_seen_at TEXT
);
CREATE INDEX IF NOT EXISTS idx_sessions_user_active ON sessions(user_id, expires_at) WHERE revoked_at IS NULL;
