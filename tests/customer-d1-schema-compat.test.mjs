import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

test('customer creation supplies timestamps for legacy and unified D1 schemas', async () => {
  const source = await readFile(new URL('../infrastructure/cloudflare/worker-template/src/index.mjs', import.meta.url), 'utf8');
  assert.match(source, /store_customers\(id,store_id,name,email,phone,country,city,created_at,updated_at\)/);
  assert.match(source, /const now = new Date\(\)\.toISOString\(\);/);
});
