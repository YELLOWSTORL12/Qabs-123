-- Read-only schema snapshot from Cloudflare D1
-- Database: qabs-backup-restore-synthetic-20261107
-- Database ID: 92d4ae8c-2dfc-4eac-bed9-0f54f88e7552
-- Captured: 2026-11-20
-- Schema only; no table rows or customer data.

-- table: synthetic_child
CREATE TABLE synthetic_child(id TEXT PRIMARY KEY, parent_id TEXT NOT NULL REFERENCES synthetic_parent(id));

-- table: synthetic_parent
CREATE TABLE synthetic_parent(id TEXT PRIMARY KEY, label TEXT NOT NULL);
