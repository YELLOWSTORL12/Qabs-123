import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const [core, unified] = await Promise.all([
  readFile(new URL('../migrations/0001_qabs_core.sql', import.meta.url), 'utf8'),
  readFile(new URL('../migrations/0006_unified_qabs_data_plane.sql', import.meta.url), 'utf8')
]);

test('migration 0006 keeps the canonical invoices table from 0001', () => {
  assert.match(core, /CREATE TABLE IF NOT EXISTS invoices\s*\([\s\S]*customer_user_id TEXT NOT NULL/);
  assert.match(core, /amount_minor INTEGER NOT NULL/);
  assert.doesNotMatch(unified, /CREATE TABLE IF NOT EXISTS invoices\s*\(/);
  assert.match(unified, /`invoices` is the canonical table created by/);
  assert.match(unified, /`customer_user_id`/);
  assert.match(unified, /`amount_minor`/);
});
