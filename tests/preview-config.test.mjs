import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const config = readFileSync(new URL('../wrangler.toml', import.meta.url), 'utf8');

test('public preview exposes only the isolated QABS API and partnerships staging Workers', () => {
  assert.match(config, /^name\s*=\s*"qabs-123-preview-c31cc600"\s*$/m);
  assert.match(config, /^workers_dev\s*=\s*false\s*$/m);

  const serviceBindings = [...config.matchAll(/\[\[services\]\]([\s\S]*?)(?=\n\[\[|$)/g)]
    .map((match) => match[1]);
  assert.equal(serviceBindings.length, 2, 'preview must expose exactly the API and partnerships service bindings');

  const apiBinding = serviceBindings.find(binding => /^binding\s*=\s*"API"\s*$/m.test(binding));
  const partnershipsBinding = serviceBindings.find(binding => /^binding\s*=\s*"PARTNERSHIPS"\s*$/m.test(binding));
  assert.ok(apiBinding, 'isolated API service binding must exist');
  assert.ok(partnershipsBinding, 'isolated partnerships service binding must exist');
  assert.match(apiBinding, /^service\s*=\s*"qabs-isolated-staging-worker-staging"\s*$/m);
  assert.match(partnershipsBinding, /^service\s*=\s*"qabs-partnerships-preview-20261113"\s*$/m);
  for (const binding of serviceBindings) {
    assert.doesNotMatch(binding, /service\s*=\s*"(?:qabs-stores|qabs-commerce|qabs-production)[^"]*"/i);
    assert.match(binding, /^environment\s*=\s*"production"\s*$/m,
      'the selected environment belongs to an explicitly named isolated staging Worker service');
  }
});
