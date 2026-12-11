-- Apply only to the isolated preview D1; never include in production migrations.
CREATE TABLE IF NOT EXISTS qabs_guest_preview_workspaces (
  token_hash TEXT PRIMARY KEY,
  ip_hash TEXT NOT NULL,
  data_json TEXT NOT NULL,
  revision INTEGER NOT NULL DEFAULT 0,
  expires_at INTEGER NOT NULL,
  last_write_ms INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS qabs_guest_preview_workspaces_ip ON qabs_guest_preview_workspaces(ip_hash);
CREATE INDEX IF NOT EXISTS qabs_guest_preview_workspaces_expiry ON qabs_guest_preview_workspaces(expires_at);
