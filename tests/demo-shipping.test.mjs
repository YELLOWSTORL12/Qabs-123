import test from 'node:test';
import assert from 'node:assert/strict';
import { demoShippingQuote } from '../src/utils/demo-shipping.mjs';
const input={storeId:'demo-store',currency:'YER',zoneCountry:'ye',destination:'YE',rate:'12.50',freeAbove:'100',subtotal:'99.99'};
test('sample delivery uses minshop flat-rate calculator and threshold',()=>{
 assert.deepEqual(demoShippingQuote(input).map(q=>[q.amountMinor,q.free,q.currency]),[[1250,false,'YER']]);
 assert.deepEqual(demoShippingQuote({...input,subtotal:'100.00'}).map(q=>[q.amountMinor,q.free]),[[0,true]]);
 assert.deepEqual(demoShippingQuote({...input,destination:'SA'}),[]);
});
test('sample shipping rejects bad amounts and country formats',()=>{
 for(const patch of [{rate:'1.234'},{rate:'-1'},{rate:'1000001'},{subtotal:'1e2'},{freeAbove:' '},{zoneCountry:'YEM'},{destination:'*'}]) assert.throws(()=>demoShippingQuote({...input,...patch}));
 assert.equal(demoShippingQuote({...input,freeAbove:'',rate:'0',subtotal:'0'})[0].amountMinor,0);
});
