-- One-time authentication tokens for email verification and password recovery.
-- Apply this additive migration only to an isolated preview D1 database after reviewing the target.
PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS auth_action_tokens (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  purpose TEXT NOT NULL CHECK (purpose IN ('email_verification','password_reset')),
  token_hash TEXT NOT NULL UNIQUE,
  expires_at TEXT NOT NULL,
  consumed_at TEXT,
  invalidated_at TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  CHECK (consumed_at IS NULL OR invalidated_at IS NULL)
);

CREATE INDEX IF NOT EXISTS idx_auth_action_tokens_user_purpose
  ON auth_action_tokens(user_id, purpose, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_auth_action_tokens_expiry
  ON auth_action_tokens(expires_at)
  WHERE consumed_at IS NULL AND invalidated_at IS NULL;
