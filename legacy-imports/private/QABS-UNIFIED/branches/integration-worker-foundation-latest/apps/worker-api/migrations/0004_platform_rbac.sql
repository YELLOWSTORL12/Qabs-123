-- Platform-level role assignments are separate from tenant/store memberships.
-- No roles are auto-assigned by signup. Provision privileged assignments through
-- a reviewed, authenticated administrative workflow only.
CREATE TABLE IF NOT EXISTS platform_role_assignments (
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  role TEXT NOT NULL CHECK (role IN (
    'customer','merchant','partner','staff','support_agent',
    'compliance_officer','admin','super_admin'
  )),
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','suspended','revoked')),
  granted_by_user_id TEXT REFERENCES users(id) ON DELETE RESTRICT,
  granted_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  PRIMARY KEY (user_id, role)
);
CREATE INDEX IF NOT EXISTS idx_platform_roles_role_status
  ON platform_role_assignments(role, status);
