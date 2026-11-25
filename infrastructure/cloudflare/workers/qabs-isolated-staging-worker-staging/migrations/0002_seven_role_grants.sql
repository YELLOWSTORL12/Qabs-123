-- Explicit local migration; never apply to a remote database without a backup and approval.
-- Run all statements together as a single atomic D1 batch; do not execute statements separately.
-- Preserve all existing grants and fail if the copy violates the new constraint.
CREATE TABLE staging_user_role_grants_v2 (
  grant_id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES staging_users(id) ON DELETE CASCADE,
  role TEXT NOT NULL CHECK(role IN ('customer','admin','super_admin','staff','partner','store_owner','store_staff','support_agent','compliance_officer')),
  granted_by TEXT REFERENCES staging_users(id) ON DELETE RESTRICT,
  granted_at TEXT NOT NULL,
  revoked_by TEXT REFERENCES staging_users(id) ON DELETE RESTRICT,
  revoked_at TEXT,
  reason TEXT NOT NULL
);
INSERT INTO staging_user_role_grants_v2 SELECT grant_id,user_id,role,granted_by,granted_at,revoked_by,revoked_at,reason FROM staging_user_role_grants;
DROP TABLE staging_user_role_grants;
ALTER TABLE staging_user_role_grants_v2 RENAME TO staging_user_role_grants;
CREATE UNIQUE INDEX idx_staging_active_user_role ON staging_user_role_grants(user_id, role) WHERE revoked_at IS NULL;
CREATE INDEX idx_staging_role_grants_user ON staging_user_role_grants(user_id, granted_at DESC);
