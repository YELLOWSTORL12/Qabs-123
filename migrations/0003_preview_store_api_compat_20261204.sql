-- Add the canonical store API table expected by the isolated preview Worker.
-- Apply only to qabs-portal-preview-isolated-20261204 after verifying the backup.
-- Existing store_drafts and lifecycle tables are retained unchanged.

CREATE TABLE IF NOT EXISTS stores (
  id TEXT PRIMARY KEY,
  owner_user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name TEXT NOT NULL CHECK (length(name) BETWEEN 2 AND 100),
  slug TEXT NOT NULL UNIQUE,
  status TEXT NOT NULL DEFAULT 'draft'
    CHECK (status IN ('draft','submitted','approved','published','changes_requested','rejected','suspended')),
  review_note TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_stores_owner_updated
  ON stores(owner_user_id, updated_at DESC);

CREATE INDEX IF NOT EXISTS idx_stores_status_updated
  ON stores(status, updated_at DESC);
