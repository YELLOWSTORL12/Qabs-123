import test from 'node:test';
import assert from 'node:assert/strict';
import { computeShipping, quoteShipping } from '../legacy-imports/minshop/shipping/calculator.mjs';
const config = { enabled: true, zones: [{ countries: ['SA'], freeOverCents: 5000, rates: [
  { label: 'standard', pricing: { type: 'weight', bands: [{ upToGrams: 1000, amountCents: 500 }] } },
  { label: 'pickup', pricing: { type: 'pickup', amountCents: 0 } }
] }] };
test('weight band and threshold return available options', () => {
 const q = quoteShipping(config, {country:'sa',subtotalCents:5000,itemWeightGrams:1000});
 assert.deepEqual(q.options.map(x=>x.label), ['Free shipping','standard','pickup']);
});
test('unknown or overweight shipping never unlocks free delivery', () => {
 for (const w of [null,1001]) { const q=quoteShipping(config,{country:'SA',subtotalCents:5000,itemWeightGrams:w}); assert.deepEqual(q.options.map(x=>x.label),['pickup']); }
});
test('disabled or unsupported destination does not offer shipping', () => {
 assert.deepEqual(computeShipping(5000,'SA',{...config,enabled:false}),[]);
 assert.deepEqual(computeShipping(5000,'YE',config),[]);
});
