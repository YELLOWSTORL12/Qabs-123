import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import { readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
for (const [name, directory, revision, count] of [
  ['minshop', 'legacy-imports/minshop/storefront-themes', 'c964bf746926ae039a97d69720eee26fb97ba06f', 21],
  ['QuickCart', 'legacy-imports/quickcart/storefront-reference', '5c3af9cd66521e4cb4a1660b9bb2d9ad324d1f5c', 6],
]) {
  test(`${name} reference matches pinned file hashes`, async () => {
    const base = path.join(root, directory);
    const manifest = JSON.parse(await readFile(path.join(base,'manifest.json'),'utf8'));
    assert.equal(manifest.revision, revision);
    assert.equal(manifest.license, 'MIT');
    assert.equal(Object.keys(manifest.files).length, count);
    for (const [file, expected] of Object.entries(manifest.files)) {
      assert.ok(!path.isAbsolute(file) && !file.split('/').includes('..'));
      const content=await readFile(path.join(base,file));
      assert.equal(createHash('sha256').update(content).digest('hex'), expected, file);
    }
    assert.match(await readFile(path.join(base, name==='minshop'?'LICENSE':'LICENSE.md'),'utf8'), /MIT License/);
  });
}
