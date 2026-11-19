CREATE TABLE staging_audit_events (id TEXT PRIMARY KEY, tenant_id TEXT, actor_id TEXT, action TEXT NOT NULL, resource_type TEXT NOT NULL, resource_id TEXT, metadata_json TEXT NOT NULL, created_at TEXT NOT NULL);

CREATE TABLE staging_partnership_applications (id TEXT PRIMARY KEY, tenant_id TEXT NOT NULL REFERENCES staging_tenants(id) ON DELETE CASCADE, applicant_user_id TEXT NOT NULL REFERENCES staging_users(id) ON DELETE RESTRICT, partnership_type TEXT NOT NULL, applicant_json TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'new' CHECK(status IN ('new','under_review','needs_information','approved','rejected')), admin_note TEXT, attempt_id TEXT NOT NULL, created_at TEXT NOT NULL, updated_at TEXT NOT NULL, UNIQUE (tenant_id, attempt_id));

CREATE TABLE staging_request_messages (id TEXT PRIMARY KEY, request_id TEXT NOT NULL REFERENCES staging_requests(id) ON DELETE CASCADE, tenant_id TEXT NOT NULL REFERENCES staging_tenants(id) ON DELETE CASCADE, author_id TEXT NOT NULL REFERENCES staging_users(id) ON DELETE RESTRICT, body TEXT NOT NULL, created_at TEXT NOT NULL);

CREATE TABLE staging_requests (id TEXT PRIMARY KEY, tenant_id TEXT NOT NULL REFERENCES staging_tenants(id) ON DELETE CASCADE, created_by TEXT NOT NULL REFERENCES staging_users(id) ON DELETE RESTRICT, kind TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'draft', payload_json TEXT NOT NULL, attempt_id TEXT NOT NULL, created_at TEXT NOT NULL, updated_at TEXT NOT NULL, UNIQUE (tenant_id, attempt_id));

CREATE TABLE staging_sessions (
  token_hash TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES staging_users(id) ON DELETE CASCADE,
  expires_at INTEGER NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE staging_tenant_members (tenant_id TEXT NOT NULL REFERENCES staging_tenants(id) ON DELETE CASCADE, user_id TEXT NOT NULL REFERENCES staging_users(id) ON DELETE CASCADE, role TEXT NOT NULL DEFAULT 'owner', created_at TEXT NOT NULL, PRIMARY KEY (tenant_id, user_id), UNIQUE (user_id));

CREATE TABLE staging_tenants (id TEXT PRIMARY KEY, name TEXT NOT NULL, created_at TEXT NOT NULL);

CREATE TABLE staging_users (
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'customer',
  created_at TEXT NOT NULL
);