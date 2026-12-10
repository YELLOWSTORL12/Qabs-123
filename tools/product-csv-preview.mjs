// Isolated local preview only: does not fetch, store, or import any data.
import { createRequire } from 'node:module';
const Papa = createRequire(import.meta.url)('../third_party/papaparse-5.7.0/papaparse.min.cjs');
const MAX_BYTES = 1_000_000, MAX_ROWS = 1000, MAX_COLUMNS = 40, MAX_CELL = 10_000;
const forbidden = new Set(['__proto__', 'prototype', 'constructor']);
export function previewProductCsv(text) {
  if (typeof text !== 'string' || !text.trim()) throw new Error('CSV must be a non-empty string');
  if (Buffer.byteLength(text, 'utf8') > MAX_BYTES) throw new Error('CSV exceeds byte limit');
  const result = Papa.parse(text, { header: false, delimiter: ',', skipEmptyLines: 'greedy', dynamicTyping: false });
  if (result.errors.length) throw new Error('Invalid CSV');
  if (result.data.length > MAX_ROWS + 1) throw new Error('CSV exceeds row limit');
  const [first, ...rows] = result.data;
  if (!first || !first.length || first.length > MAX_COLUMNS) throw new Error('Invalid header count');
  const headers = first.map(h => h.trim());
  const seen = new Set();
  for (const h of headers) {
    const key = h.toLocaleLowerCase('en-US');
    if (!h || h.length > MAX_CELL || forbidden.has(key) || seen.has(key)) throw new Error('Invalid or duplicate header');
    seen.add(key);
  }
  for (const row of rows) {
    if (row.length !== headers.length) throw new Error('CSV row does not match header count');
    if (row.some(cell => cell.length > MAX_CELL)) throw new Error('CSV cell exceeds limit');
  }
  return { headers, rows };
}
