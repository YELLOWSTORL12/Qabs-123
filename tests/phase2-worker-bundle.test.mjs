import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const workerDir = resolve(root, 'infrastructure/cloudflare/workers/qabs-digital-portal-staging');
const configPath = resolve(workerDir, 'wrangler.phase2-preview.toml');

test('phase2 Worker entry bundles every static module', async () => {
  const result = await build({
    entryPoints: [resolve(workerDir, 'worker.mjs')],
    bundle: true,
    write: false,
    platform: 'browser',
    format: 'esm',
    target: 'es2022',
    sourcemap: false,
    metafile: true,
    logLevel: 'silent',
  });
  assert.equal(result.errors.length, 0);
  const outputs = Object.values(result.metafile.outputs);
  assert.equal(outputs.length, 1);
  assert.ok(outputs[0].bytes > 10000, 'expected a full Worker bundle, not a single route module');
  const inputs = Object.keys(result.metafile.inputs);
  assert.ok(inputs.includes('infrastructure/cloudflare/workers/qabs-digital-portal-staging/services-api.mjs'));
  assert.ok(inputs.length > 20, 'expected the Worker dependency graph to be bundled');
});

test('preview Wrangler profile is pinned to the isolated D1 and has no external service bindings', async () => {
  const config = await readFile(configPath, 'utf8');
  assert.match(config, /^name = "qabs-services-phase2-preview"$/m);
  assert.match(config, /^main = "worker\.mjs"$/m);
  assert.match(config, /^workers_dev = true$/m);
  assert.match(config, /^REGISTRATION_ENABLED = "false"$/m);
  assert.match(config, /^database_name = "qabs-services-phase2-test-20261124"$/m);
  assert.match(config, /^database_id = "e1e71a81-32d6-43fb-9259-9fcaceeeda5f"$/m);
  assert.doesNotMatch(config, /^\[\[r2_buckets\]\]/m);
  assert.doesNotMatch(config, /^\[\[send_email\]\]/m);
  assert.doesNotMatch(config, /^\[\[queues\.producers\]\]/m);
  assert.doesNotMatch(config, /portal\.qabs1\.store|qabs-digital-portal-staging\.qabs1store\.workers\.dev/);
});

test('preview Worker fails closed unless isolated origin and gate secret are configured', async () => {
  const source = await readFile(resolve(workerDir, 'worker.mjs'), 'utf8');
  assert.match(source, /PHASE2_TEST_GATE/);
  assert.match(source, /X-QABS-Phase2-Gate/);
  assert.match(source, /PHASE2_PREVIEW_ORIGIN='https:\/\/qabs-services-phase2-preview\.qabs1store\.workers\.dev'/);
  assert.match(source, /incoming\.origin!==PHASE2_PREVIEW_ORIGIN/);
});
