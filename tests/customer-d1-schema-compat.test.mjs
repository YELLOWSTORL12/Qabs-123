import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

test('customer creation supplies timestamps for legacy and unified D1 schemas', async () => {
  const candidates = ['/data/index-finance.mjs', new URL('../infrastructure/cloudflare/worker-template/src/index.mjs', import.meta.url).pathname];
  let source = '';
  for (const candidate of candidates) { try { source = await readFile(candidate, 'utf8'); break; } catch {} }
  assert.ok(source, 'worker source was not found');
  assert.match(source, /store_customers\(id,store_id,name,email,phone,country,city,created_at,updated_at\)/);
  assert.match(source, /const now = new Date\(\)\.toISOString\(\);/);
});
