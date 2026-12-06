import test from 'node:test';
import assert from 'node:assert/strict';
import { runD1Smoke, validatePreviewOrigin } from '../scripts/d1-integration-smoke.mjs';

test('D1 smoke runner rejects non-preview origins before requests', () => {
  assert.throws(() => validatePreviewOrigin('https://qabs1.store'));
  assert.throws(() => validatePreviewOrigin('http://preview.qabs1.store'));
});

test('D1 smoke runner stays read-only and reports missing isolated credentials', async () => {
  const result = await runD1Smoke({ origin: 'https://preview.qabs1.store', fetchImpl: async () => new Response(JSON.stringify({}), { status: 503, headers: { 'content-type': 'application/json' } }) });
  assert.equal(result.authenticated, false);
  assert.equal(result.complete, false);
  assert.match(result.reason, /two independent preview test cookies/);
});
