import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const root = new URL('../infrastructure/cloudflare/workers/qabs-isolated-staging-worker-staging/', import.meta.url);
const moduleSource = await readFile(new URL('formation-services.mjs', root), 'utf8');
const entry = await readFile(new URL('entrypoint.mjs', root), 'utf8');
const manifest = JSON.parse(await readFile(new URL('wrangler.jsonc', root), 'utf8'));
const { assertIsolatedManifest } = await import('../infrastructure/cloudflare/workers/qabs-isolated-staging-worker-staging/manifest-guard.mjs');
const { formationServicesRoute } = await import('../infrastructure/cloudflare/workers/qabs-isolated-staging-worker-staging/formation-services.mjs');

test('isolated staging formation services use authenticated tenant-scoped storage', () => {
  assert.match(moduleSource, /currentUser\(env\.DB, request\)/);
  assert.match(moduleSource, /tenantFor\(env\.DB, user\)/);
  assert.match(moduleSource, /WHERE tenant_id=\?1 AND created_by=\?2/);
  assert.match(moduleSource, /WHERE id=\?1 AND tenant_id=\?2 AND created_by=\?3/);
  assert.match(moduleSource, /ensureSchema\(env\.DB\)/);
});

test('isolated staging exposes catalog, drafts and explicit submission without payments or filings', () => {
  for (const path of ['/api/formation-services/catalog', '/api/formation-services/requests', '/company-formation']) {
    assert.ok(moduleSource.includes(path), `missing route: ${path}`);
  }
  assert.match(moduleSource, /REQUIRED_FIELDS_MISSING/);
  assert.match(moduleSource, /SET payload_json=\?1,status='submitted'/);
  assert.match(moduleSource, /input\?\.payload/);
  assert.match(moduleSource, /status='draft'\"\)\.bind\(JSON\.stringify\(data\)/);
  assert.match(moduleSource, /status='submitted'/);
  assert.match(moduleSource, /paymentCollected:false/);
  assert.match(moduleSource, /governmentFiling:\s*false/);
  assert.match(moduleSource, /no-store/);
});

test('isolated staging worker routes formation module and links it from workspace', async () => {
  assert.match(entry, /import \{ formationServicesRoute \} from '\.\/formation-services\.mjs'/);
  assert.match(entry, /await formationServicesRoute\(request, serviceEnv, url\)/);
  const ui = await (await import('node:fs/promises')).readFile(new URL('../infrastructure/cloudflare/workers/qabs-isolated-staging-worker-staging/workspace-ui.mjs', import.meta.url), 'utf8');
  assert.match(ui, /href="\/company-formation"/);
});

test('legacy single-D1 Wrangler config fails the split manifest guard', () => {
  assert.throws(() => assertIsolatedManifest(manifest), /split staging vars mismatch/);
  assert.equal(manifest.env.staging.name, 'qabs-isolated-staging-worker-staging');
});

test('isolated formation Worker module imports successfully', () => {
  assert.equal(typeof formationServicesRoute, 'function');
});
