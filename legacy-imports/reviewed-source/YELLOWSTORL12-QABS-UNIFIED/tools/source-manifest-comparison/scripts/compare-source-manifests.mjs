// Non-production source provenance utility: compares declared manifest hashes, not file contents.
import {readFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';

export function normalizeManifest(value) {
  if (!value || typeof value !== 'object' || !Array.isArray(value.files))
    throw new Error('Manifest must be an object with a files array');
  const entries = new Map();
  for (const item of value.files) {
    if (!item || typeof item !== 'object' || typeof item.path !== 'string' ||
        item.path.length === 0 || item.path.length > 4096 ||
        /[\x00-\x1f\x7f\\]/.test(item.path) || item.path.startsWith('/') ||
        /^[A-Za-z]:/.test(item.path) || item.path.split('/').some(p => p === '' || p === '.' || p === '..'))
      throw new Error('Invalid manifest path');
    if (!Number.isSafeInteger(item.size) || item.size < 0 ||
        typeof item.sha256 !== 'string' || !/^[a-fA-F0-9]{64}$/.test(item.sha256))
      throw new Error('Invalid file size or SHA-256');
    if (entries.has(item.path)) throw new Error('Duplicate manifest path');
    entries.set(item.path, {size: item.size, sha256: item.sha256.toLowerCase()});
  }
  return entries;
}

export function compareManifests(left, right) {
  const a = normalizeManifest(left), b = normalizeManifest(right);
  const rows = [];
  for (const path of [...new Set([...a.keys(), ...b.keys()])].sort()) {
    const l = a.get(path), r = b.get(path);
    let status;
    if (!l) status = 'only_right';
    else if (!r) status = 'only_left';
    else status = l.size === r.size && l.sha256 === r.sha256 ? 'identical' : 'different';
    rows.push({path, status});
  }
  const counts = {identical: 0, different: 0, only_left: 0, only_right: 0};
  for (const row of rows) counts[row.status]++;
  return {left_count: a.size, right_count: b.size, counts, files: rows,
    interpretation: 'Compares declared SHA-256 and size only; does not establish provenance, completeness, live state, or actual source content.'};
}

async function main(args) {
  const strict = args.includes('--strict');
  const operands = args.filter(a => a !== '--strict');
  if (operands.length !== 2 || args.some(a => a.startsWith('--') && a !== '--strict')) {
    console.error('Usage: node compare-source-manifests.mjs [--strict] LEFT.json RIGHT.json');
    return 2;
  }
  try {
    const [left, right] = await Promise.all(operands.map(async p => JSON.parse(await readFile(p, 'utf8'))));
    const result = compareManifests(left, right);
    console.log(JSON.stringify(result, null, 2));
    return strict && (result.counts.different || result.counts.only_left || result.counts.only_right) ? 1 : 0;
  } catch {
    // Never log JSON or filesystem contents that may include sensitive information.
    console.error('Unable to read or validate one or both manifests.');
    return 2;
  }
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href)
  process.exitCode = await main(process.argv.slice(2));
