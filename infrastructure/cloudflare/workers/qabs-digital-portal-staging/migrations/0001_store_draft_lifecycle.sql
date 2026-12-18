-- Add a separately versioned review lifecycle without rebuilding store_drafts.
-- Existing draft IDs, content rows, projects and foreign keys remain unchanged.
PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS store_draft_lifecycle (
  draft_id TEXT PRIMARY KEY REFERENCES store_drafts(id) ON DELETE CASCADE,
  owner_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  status TEXT NOT NULL CHECK (status IN ('submitted','changes_requested','approved','rejected')),
  submitted_at TEXT NOT NULL,
  reviewed_at TEXT,
  reviewed_by TEXT REFERENCES users(id),
  review_note TEXT NOT NULL DEFAULT '',
  updated_at TEXT NOT NULL,
  CHECK ((status = 'submitted' AND reviewed_at IS NULL AND reviewed_by IS NULL)
      OR (status <> 'submitted' AND reviewed_at IS NOT NULL AND reviewed_by IS NOT NULL))
);
CREATE INDEX IF NOT EXISTS store_draft_lifecycle_queue
  ON store_draft_lifecycle(status, submitted_at, draft_id);

CREATE TABLE IF NOT EXISTS store_draft_lifecycle_events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  draft_id TEXT NOT NULL REFERENCES store_drafts(id) ON DELETE CASCADE,
  actor_id TEXT NOT NULL REFERENCES users(id),
  action TEXT NOT NULL CHECK (action IN ('submitted','approved','changes_requested','rejected')),
  note TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS store_draft_lifecycle_events_draft
  ON store_draft_lifecycle_events(draft_id, id DESC);
