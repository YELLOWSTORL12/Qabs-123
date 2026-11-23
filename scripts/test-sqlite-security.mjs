import {spawnSync} from 'node:child_process';

// Fail explicitly rather than silently skip the SQLite-backed security regressions.
try {
  const {DatabaseSync} = await import('node:sqlite');
  if (!DatabaseSync) throw new Error('DatabaseSync is unavailable');
} catch {
  console.error('SQLite security tests require a Node.js version with node:sqlite (recommended: Node 24).');
  process.exit(1);
}
const result = spawnSync(process.execPath, ['--test',
  'tests/service-route-isolation.test.mjs',
  'tests/store-links-isolation.test.mjs',
  'tests/native-product-idempotency.test.mjs',
  'tests/native-product-detail-isolation.test.mjs',
  'tests/native-order-isolation.test.mjs',
  'tests/native-test-order-isolation.test.mjs',
  'tests/native-create-isolation.test.mjs',
  'tests/isolated-session-commerce-journey.test.mjs',
  'tests/password-recovery-race.test.mjs',
], {stdio:'inherit'});
if (result.error) { console.error('Could not start security tests:', result.error.message); process.exit(1); }
if (result.status === null) { console.error('Security tests did not exit normally.'); process.exit(1); }
process.exit(result.status);
