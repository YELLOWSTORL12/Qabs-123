-- Authentication support tables. Proposal only; not applied to any remote D1 database.
CREATE TABLE IF NOT EXISTS auth_rate_limits (
  scope TEXT NOT NULL CHECK (scope IN ('signup','login')),
  key_hash TEXT NOT NULL,
  window_started_at INTEGER NOT NULL,
  attempt_count INTEGER NOT NULL CHECK (attempt_count >= 0),
  PRIMARY KEY (scope, key_hash)
);
CREATE INDEX IF NOT EXISTS idx_sessions_user_expiry ON sessions(user_id, expires_at);
CREATE INDEX IF NOT EXISTS idx_sessions_expiry ON sessions(expires_at);
