-- Read-only schema snapshot from Cloudflare D1
-- Database: qabs-partnerships-preview-db-20261113
-- Database ID: a14876e3-0569-4f55-a0c2-862e5f6200f4
-- Captured: 2026-11-20
-- Schema only; no table rows or customer data.

-- table: staging_audit_events
CREATE TABLE staging_audit_events (id TEXT PRIMARY KEY, tenant_id TEXT, actor_id TEXT, action TEXT NOT NULL, resource_type TEXT NOT NULL, resource_id TEXT, metadata_json TEXT NOT NULL, created_at TEXT NOT NULL);

-- table: staging_partnership_applications
CREATE TABLE staging_partnership_applications (id TEXT PRIMARY KEY, tenant_id TEXT NOT NULL REFERENCES staging_tenants(id) ON DELETE CASCADE, applicant_user_id TEXT NOT NULL REFERENCES staging_users(id) ON DELETE RESTRICT, partnership_type TEXT NOT NULL, applicant_json TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'new' CHECK(status IN ('new','under_review','needs_information','approved','rejected')), admin_note TEXT, attempt_id TEXT NOT NULL, created_at TEXT NOT NULL, updated_at TEXT NOT NULL, UNIQUE (tenant_id, attempt_id));

-- table: staging_request_messages
CREATE TABLE staging_request_messages (id TEXT PRIMARY KEY, request_id TEXT NOT NULL REFERENCES staging_requests(id) ON DELETE CASCADE, tenant_id TEXT NOT NULL REFERENCES staging_tenants(id) ON DELETE CASCADE, author_id TEXT NOT NULL REFERENCES staging_users(id) ON DELETE RESTRICT, body TEXT NOT NULL, created_at TEXT NOT NULL);

-- table: staging_requests
CREATE TABLE staging_requests (id TEXT PRIMARY KEY, tenant_id TEXT NOT NULL REFERENCES staging_tenants(id) ON DELETE CASCADE, created_by TEXT NOT NULL REFERENCES staging_users(id) ON DELETE RESTRICT, kind TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'draft', payload_json TEXT NOT NULL, attempt_id TEXT NOT NULL, created_at TEXT NOT NULL, updated_at TEXT NOT NULL, UNIQUE (tenant_id, attempt_id));

-- table: staging_sessions
CREATE TABLE staging_sessions (
  token_hash TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES staging_users(id) ON DELETE CASCADE,
  expires_at INTEGER NOT NULL,
  created_at TEXT NOT NULL
);

-- table: staging_tenant_members
CREATE TABLE staging_tenant_members (tenant_id TEXT NOT NULL REFERENCES staging_tenants(id) ON DELETE CASCADE, user_id TEXT NOT NULL REFERENCES staging_users(id) ON DELETE CASCADE, role TEXT NOT NULL DEFAULT 'owner', created_at TEXT NOT NULL, PRIMARY KEY (tenant_id, user_id), UNIQUE (user_id));

-- table: staging_tenants
CREATE TABLE staging_tenants (id TEXT PRIMARY KEY, name TEXT NOT NULL, created_at TEXT NOT NULL);

-- table: staging_users
CREATE TABLE staging_users (
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'customer',
  created_at TEXT NOT NULL
);

-- index: idx_staging_audit_tenant_created
CREATE INDEX idx_staging_audit_tenant_created ON staging_audit_events(tenant_id, created_at DESC);

-- index: idx_staging_members_user
CREATE INDEX idx_staging_members_user ON staging_tenant_members(user_id);

-- index: idx_staging_messages_request
CREATE INDEX idx_staging_messages_request ON staging_request_messages(request_id, created_at);

-- index: idx_staging_partnership_applicant
CREATE INDEX idx_staging_partnership_applicant ON staging_partnership_applications(applicant_user_id, created_at DESC);

-- index: idx_staging_partnership_one_active_per_user
CREATE UNIQUE INDEX idx_staging_partnership_one_active_per_user ON staging_partnership_applications(applicant_user_id) WHERE status IN ('new','under_review','needs_information');

-- index: idx_staging_partnership_status_created
CREATE INDEX idx_staging_partnership_status_created ON staging_partnership_applications(status, created_at DESC);

-- index: idx_staging_requests_tenant_updated
CREATE INDEX idx_staging_requests_tenant_updated ON staging_requests(tenant_id, updated_at DESC);

-- index: idx_staging_sessions_expiry
CREATE INDEX idx_staging_sessions_expiry ON staging_sessions(expires_at);
