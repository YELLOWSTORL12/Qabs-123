import test from 'node:test';
import assert from 'node:assert/strict';
import {createDemoCartOrders} from '../src/utils/guest-cart.mjs';
const ts='2026-12-11T00:00:00.000Z';
const base={id:'11111111-1111-4111-8111-111111111111',products:[{id:'22222222-2222-4222-8222-222222222222',name:'A',priceMinor:250,quantity:3},{id:'33333333-3333-4333-8333-333333333333',name:'B',priceMinor:100,quantity:1}],orders:[]};
const items=[{productId:base.products[0].id,quantity:2},{productId:base.products[1].id,quantity:1}];
const ids=()=>{let i=0;return()=>['44444444-4444-4444-8444-444444444444','55555555-5555-4555-8555-555555555555'][i++];};
test('cart atomically creates an independent demo order per product',()=>{const result=createDemoCartOrders(base,items,ids(),ts);assert.deepEqual(result.products.map(p=>p.quantity),[1,0]);assert.deepEqual(result.orders.map(o=>o.quantity),[2,1]);assert.deepEqual(base.products.map(p=>p.quantity),[3,1]);assert.equal(base.orders.length,0);});
test('rejects invalid cart, duplicate products, stock shortages and order limit',()=>{
  for(const input of [[],[items[0],items[0]],[{...items[0],quantity:0}],[{...items[0],quantity:1.5}]])assert.throws(()=>createDemoCartOrders(base,input,ids(),ts),/invalid_cart/);
  assert.throws(()=>createDemoCartOrders(base,[{...items[0],quantity:4}],ids(),ts),/insufficient_stock/);
  assert.throws(()=>createDemoCartOrders({...base,orders:Array(29).fill({id:'old'})},items,ids(),ts),/order_limit/);
  assert.throws(()=>createDemoCartOrders(base,items,()=>base.products[0].id,ts),/invalid_order_id/);
  assert.deepEqual(base.products.map(p=>p.quantity),[3,1]);
});
