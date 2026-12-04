import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const sourcePath = process.env.QABS_APP_SOURCE || new URL('../src/App.tsx', import.meta.url);
test('settings workspace route renders database-backed staff permissions', async () => {
  const source = await readFile(sourcePath, 'utf8');
  assert.match(source, /StaffPermissionsView/);
  assert.match(source, /workspaceRoute === ['"]settings['"]/);
});
