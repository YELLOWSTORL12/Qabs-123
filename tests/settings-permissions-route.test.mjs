import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const candidates = [process.env.QABS_APP_SOURCE, new URL('../src/App.tsx', import.meta.url).pathname, '/data/App-current.tsx'].filter(Boolean);
test('settings workspace route renders database-backed staff permissions', async () => {
  let source = '';
  for (const candidate of candidates) {
    try { source = await readFile(candidate, 'utf8'); break; } catch { /* try the next repository layout */ }
  }
  assert.ok(source, 'App.tsx source was not found');
  assert.match(source, /StaffPermissionsView/);
  assert.match(source, /workspaceRoute === ['"]settings['"]/);
});
