import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

test('Cloudflare worker template parses as JavaScript', () => {
  const worker = fileURLToPath(new URL('../infrastructure/cloudflare/worker-template/src/index.mjs', import.meta.url));
  const result = spawnSync(process.execPath, ['--check', worker], { encoding: 'utf8' });
  assert.equal(result.status, 0, result.stderr || result.error?.message);
});
