-- Dedicated throttling for email-token workflows.
CREATE TABLE IF NOT EXISTS auth_action_rate_limits (
  scope TEXT NOT NULL CHECK (scope IN ('verification_resend','password_reset_request')),
  key_hash TEXT NOT NULL,
  window_started_at INTEGER NOT NULL,
  attempt_count INTEGER NOT NULL CHECK (attempt_count >= 0),
  PRIMARY KEY (scope, key_hash)
);
