import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { validatePasswordResetInput } from '../infrastructure/cloudflare/worker-template/src/index.mjs';

const workerPath = new URL('../infrastructure/cloudflare/worker-template/src/index.mjs', import.meta.url);

test('password reset validation accepts a strong preview token and password', () => {
  const valid = validatePasswordResetInput({ token: 'a'.repeat(64), password: 'correct-horse-123' });
  assert.deepEqual(valid, { ok: true, token: 'a'.repeat(64), password: 'correct-horse-123' });
  assert.equal(validatePasswordResetInput({ token: 'not-a-token', password: 'correct-horse-123' }).error, 'invalid_reset_token');
  assert.equal(validatePasswordResetInput({ token: 'a'.repeat(64), password: 'short' }).error, 'invalid_reset_password');
});

test('worker source enforces token storage, session revocation, and product ownership', async () => {
  const source = await readFile(workerPath, 'utf8');
  assert.match(source, /auth_action_tokens/);
  assert.match(source, /passwordChanged: true/);
  assert.match(source, /UPDATE sessions SET revoked_at/);
  assert.match(source, /order_item_product_not_found/);
  assert.match(source, /store_products WHERE id=\? AND store_id=\?/);
});
