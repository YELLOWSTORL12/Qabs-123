import test from 'node:test';
import assert from 'node:assert/strict';
import {createDemoOrder,changeDemoOrderStatus} from '../src/utils/guest-orders.mjs';
const base={id:'store',products:[{id:'p',name:'Example',priceMinor:350,quantity:5}]};
test('simulated order deducts and cancellation restores stock exactly once',()=>{
  const created=createDemoOrder(base,'p',2,'o','2026-12-11T00:00:00.000Z');
  assert.equal(base.products[0].quantity,5);assert.equal(created.products[0].quantity,3);assert.equal(created.orders[0].unitPriceMinor,350);
  const cancelled=changeDemoOrderStatus(created,'o','cancelled');assert.equal(cancelled.products[0].quantity,5);
  assert.throws(()=>changeDemoOrderStatus(cancelled,'o','cancelled'),/invalid_transition/);
});
test('simulated orders cannot exceed stock or complete out of order',()=>{
  assert.throws(()=>createDemoOrder(base,'p',6,'o','x'),/insufficient_stock/);
  const created=createDemoOrder(base,'p',1,'o','x');assert.throws(()=>changeDemoOrderStatus(created,'o','completed'),/invalid_transition/);
  const processing=changeDemoOrderStatus(created,'o','processing');assert.equal(changeDemoOrderStatus(processing,'o','completed').orders[0].status,'completed');
});
