import test from 'node:test';
import assert from 'node:assert/strict';
import { previewProductCsv } from '../tools/product-csv-preview.mjs';
test('reads Arabic, BOM, comma and newline inside quoted cells', () => {
  assert.deepEqual(previewProductCsv('\ufeffالاسم,الوصف\n"ساعة, ذهبية","سطر\nثان"'), {headers:['الاسم','الوصف'],rows:[['ساعة, ذهبية','سطر\nثان']]});
});
test('keeps numbers and formula-like cells as text, without executing them', () => {
  assert.deepEqual(previewProductCsv('sku,price\n0001,=2+3').rows, [['0001','=2+3']]);
});
test('rejects empty, malformed and mismatched rows', () => {
  for (const text of ['', 'a,b\n"unclosed,x', 'a,b\n1']) assert.throws(() => previewProductCsv(text));
});
test('rejects duplicate and unsafe headers', () => {
  for (const text of ['A,a\nx,y','__proto__,name\nx,y','constructor,name\nx,y','a,\nx,y']) assert.throws(() => previewProductCsv(text));
});
test('enforces input, row, column and cell limits', () => {
  assert.throws(() => previewProductCsv('a\n'+'x'.repeat(1_000_001)));
  assert.throws(() => previewProductCsv('a\n'+'x\n'.repeat(1001)));
  assert.throws(() => previewProductCsv(Array.from({length:41},(_,i)=>'c'+i).join(',')));
  assert.throws(() => previewProductCsv('a\n'+'x'.repeat(10_001)));
});
test('accepts 1000 rows and ignores empty lines', () => {
  assert.equal(previewProductCsv('a\n'+'x\n'.repeat(1000)+'\n').rows.length, 1000);
});
