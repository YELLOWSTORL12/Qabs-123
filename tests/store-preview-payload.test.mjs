import test from 'node:test';
import assert from 'node:assert/strict';
import { storePreviewDraft } from '../infrastructure/cloudflare/worker-template/src/storePreviewPayload.mjs';
const form = (fields = []) => { const f = new FormData(); for (const [k,v] of fields) f.append(k,v); return f; };

test('maps the current wizard selections into an unpriced draft request', () => {
  const result = storePreviewDraft(form([['name',' قبس '],['kind','متجر إلكتروني'],['products','منتجات ملموسة'],['products','منتجات رقمية'],['sources','Alibaba'],['currency','YER'],['shipping','DHL']]));
  assert.equal(result.service_key,'store.setup');
  assert.equal(result.payload.name,'قبس');
  assert.deepEqual(result.payload.products,['منتجات ملموسة','منتجات رقمية']);
  assert.equal(result.payload.currency,'YER');
  assert.deepEqual(result.payload.shipping,['DHL']);
  assert.equal('amount' in result.payload,false);
  assert.equal('status' in result.payload,false);
});
test('optional fields remain empty without claiming availability', () => {
  const {payload}=storePreviewDraft(form([['name','متجر']]));
  assert.equal(payload.kind,null); assert.equal(payload.currency,null); assert.deepEqual(payload.payment,[]);
});
test('rejects spoofed ownership, prices, duplicate single fields and invalid options', () => {
  const invalid = [ [['name','x'],['customer_user_id','admin']], [['name','x'],['amount','0']], [['name','x'],['status','paid']], [['name','x'],['kind','متجر إلكتروني'],['kind','موقع تعريفي']], [['name','x'],['shipping','Fake']], [['name','x'],['currency','EUR']], [['name','x'],['products','خدمات'],['products','خدمات']], [['name',' ']], [['name','x'.repeat(101)]] ];
  for (const fields of invalid) assert.throws(()=>storePreviewDraft(form(fields)));
});
