import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import { demoDiscount } from '../src/utils/demo-discount.mjs';

test('percentage calculation floors fractional minor units and observes cap', () => {
  assert.deepEqual(demoDiscount({type:'percentage', value:15, subtotalMinor:999}), {discountMinor:149,totalMinor:850});
  assert.deepEqual(demoDiscount({type:'percentage', value:15, subtotalMinor:999, maxDiscountMinor:100}), {discountMinor:100,totalMinor:899});
});
test('fixed discount cannot exceed subtotal', () => {
  assert.deepEqual(demoDiscount({type:'fixed_amount', value:1000, subtotalMinor:350}), {discountMinor:350,totalMinor:0});
  assert.deepEqual(demoDiscount({type:'fixed_amount', value:0, subtotalMinor:0}), {discountMinor:0,totalMinor:0});
});
test('rejects invalid and unsafe sample inputs', () => {
  for (const input of [
    {type:'percentage',value:101,subtotalMinor:100}, {type:'percentage',value:-1,subtotalMinor:100},
    {type:'percentage',value:1.5,subtotalMinor:100}, {type:'percentage',value:1,subtotalMinor:NaN},
    {type:'percentage',value:1,subtotalMinor:100000001}, {type:'percentage',value:1,subtotalMinor:100,maxDiscountMinor:-1},
    {type:'fixed_amount',value:1,subtotalMinor:100,maxDiscountMinor:10}, {type:'other',value:1,subtotalMinor:100},
  ]) assert.throws(() => demoDiscount(input), /Invalid sample discount/);
});
