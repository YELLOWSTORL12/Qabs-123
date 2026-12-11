import {test} from 'node:test';
import assert from 'node:assert/strict';
import {newDraft,restoreDraft,changeCart,checkoutBody,validSlug} from '../src/utils/preview-public-cart.mjs';
const id='12345678-1234-4234-8234-123456789abc', id2='12345678-1234-4234-8234-123456789abd';
test('slug restricted to expected public identifier',()=>{assert.equal(validSlug('my-shop-2'),true);for(const v of ['../','foo/bar','-x','x-', '', 'x'.repeat(81)])assert.equal(validSlug(v),false);});
test('draft survives reload with synthetic identity and stable idempotency key',()=>{let d=newDraft(()=>id);d=changeCart(d,id2,2);const restored=restoreDraft(JSON.stringify(d));assert.deepEqual(checkoutBody(restored),{customer_name:'عميل تجريبي',customer_email:`preview-${id}@example.invalid`,items:[{product_id:id2,quantity:2}],idempotency_key:`preview-${id}`});});
test('uncertain checkout cannot change cart until resolved',()=>{let d=changeCart(newDraft(()=>id),id2,1);d.uncertain=true;assert.throws(()=>changeCart(d,id2,2),/checkout_unresolved/);assert.deepEqual(restoreDraft(JSON.stringify(d)),d);});
test('malformed persisted drafts and invalid carts are rejected',()=>{assert.equal(restoreDraft('{}'),null);const d=newDraft(()=>id);assert.throws(()=>changeCart(d,id2,100));assert.throws(()=>checkoutBody(d),/empty_cart/);assert.equal(restoreDraft(JSON.stringify({...d,cart:{bad:1}})),null);});
