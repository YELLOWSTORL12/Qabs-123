import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const source = await readFile(new URL('../infrastructure/cloudflare/workers/qabs-commerce-tenant-isolation-preview-20261107/worker.mjs', import.meta.url), 'utf8');

test('store creation validates plan ids against approved database plans', () => {
  assert.ok(source.includes(String.raw\`SELECT id FROM qs_plans WHERE id=? AND status=\\'approved\\'\`));
  assert.doesNotMatch(source, /!\\['basic','growth','partner'\\]\\.includes\\(b\\.plan_id\\)/);
});
