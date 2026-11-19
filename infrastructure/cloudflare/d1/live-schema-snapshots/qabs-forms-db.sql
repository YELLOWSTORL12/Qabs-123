-- Read-only schema snapshot from Cloudflare D1
-- Database: qabs-forms-db
-- Database ID: 5ce0fa7f-d455-4db0-bdeb-b9caec7b24fa
-- Captured: 2026-11-20
-- Schema only; no table rows or customer data.

-- table: notification_outbox
CREATE TABLE notification_outbox (
 request_id TEXT PRIMARY KEY,
 idempotency_key TEXT NOT NULL UNIQUE,
 payload_hash TEXT NOT NULL,
 status TEXT NOT NULL DEFAULT 'pending',
 attempts INTEGER NOT NULL DEFAULT 0,
 resend_id TEXT,
 error_code TEXT,
 created_at TEXT NOT NULL,
 updated_at TEXT NOT NULL,
 FOREIGN KEY(request_id) REFERENCES requests(id)
);

-- table: rate_limits
CREATE TABLE rate_limits (bucket TEXT PRIMARY KEY, hits INTEGER NOT NULL, updated_at TEXT NOT NULL);

-- table: requests
CREATE TABLE requests (id TEXT PRIMARY KEY, name TEXT NOT NULL, email TEXT NOT NULL, phone TEXT, type TEXT NOT NULL, message TEXT NOT NULL, created_at TEXT NOT NULL);

-- index: notification_outbox_status
CREATE INDEX notification_outbox_status ON notification_outbox(status,created_at);
