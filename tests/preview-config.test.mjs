import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const config = readFileSync(new URL('../wrangler.toml', import.meta.url), 'utf8');

test('public preview is pinned to the isolated QABS staging API only', () => {
  assert.match(config, /^name\s*=\s*"qabs-123-preview-c31cc600"\s*$/m);
  assert.match(config, /^workers_dev\s*=\s*false\s*$/m);

  const serviceBindings = [...config.matchAll(/\[\[services\]\]([\s\S]*?)(?=\n\[\[|$)/g)]
    .map((match) => match[1]);
  assert.equal(serviceBindings.length, 1, 'preview must expose exactly one service binding');

  const binding = serviceBindings[0];
  assert.match(binding, /^binding\\s*=\\s*"API"\\s*$/m);
  assert.match(binding, /^service\\s*=\\s*"qabs-isolated-staging-worker-staging"\\s*$/m);
  assert.doesNotMatch(config, /binding\\s*=\\s*"PARTNERSHIPS"/);
  assert.doesNotMatch(binding, /service\\s*=\\s*"(?:qabs-stores|qabs-commerce|qabs-production)[^"]*"/i);
  assert.match(binding, /^environment\\s*=\\s*"production"\\s*$/m,
    'the selected environment belongs to the explicitly named isolated staging Worker service');
});
