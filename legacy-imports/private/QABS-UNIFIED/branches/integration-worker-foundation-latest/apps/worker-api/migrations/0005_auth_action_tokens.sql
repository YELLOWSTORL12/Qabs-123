-- One-time action tokens. Raw tokens are never stored; only SHA-256 digests.
CREATE TABLE IF NOT EXISTS auth_action_tokens (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  purpose TEXT NOT NULL CHECK (purpose IN ('email_verification','password_reset')),
  token_hash TEXT NOT NULL UNIQUE,
  expires_at TEXT NOT NULL,
  consumed_at TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE INDEX IF NOT EXISTS idx_auth_action_user_purpose
  ON auth_action_tokens(user_id, purpose, expires_at);
CREATE INDEX IF NOT EXISTS idx_auth_action_expiry
  ON auth_action_tokens(expires_at) WHERE consumed_at IS NULL;
