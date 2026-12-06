import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const migrationPath = fileURLToPath(new URL('../migrations/0006_unified_qabs_data_plane.sql', import.meta.url));

test('migration 0006 matches the canonical D1 schema', async () => {
  const sql = await readFile(migrationPath, 'utf8');
  assert.match(sql, /CREATE TABLE IF NOT EXISTS formation_cases/);
  assert.match(sql, /service_request_id TEXT REFERENCES service_requests\(id\)/);
  assert.doesNotMatch(sql, /REFERENCES requests\(id\)/);
  assert.doesNotMatch(sql, /idx_invoices_customer_status/);
});
