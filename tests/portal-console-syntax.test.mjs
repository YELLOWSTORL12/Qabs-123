import test from 'node:test';
import assert from 'node:assert/strict';
import { Script } from 'node:vm';
import { integrateConsole } from '../infrastructure/cloudflare/workers/qabs-digital-portal-staging/console-ui.mjs';

test('the console script served by the portal parses successfully', () => {
  const { JS } = integrateConsole({ JS: '', CSS: '' });
  assert.doesNotThrow(() => new Script(JS, { filename: 'portal-console.js' }));
});
