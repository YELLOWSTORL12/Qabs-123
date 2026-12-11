import test from 'node:test';
import assert from 'node:assert/strict';
import { submitStorePreviewDraft } from '../infrastructure/cloudflare/worker-template/src/storePreviewClient.mjs';
const token = 'a'.repeat(32);
const form = () => { const f = new FormData(); f.append('name','متجر تجريبي'); f.append('currency','YER'); return f; };
const json = (obj,status=200) => new Response(JSON.stringify(obj),{status,headers:{'Content-Type':'application/json'}});

test('fetches same-origin session and posts a draft with CSRF token', async () => {
  const calls=[];
  const fetcher=async (path,opts) => { calls.push([path,opts]); return calls.length===1 ? json({csrfToken:token,id:'u1'}) : json({request:{id:'r1',status:'draft'}},201); };
  assert.deepEqual(await submitStorePreviewDraft(form(),fetcher),{requestId:'r1',status:'draft'});
  assert.equal(calls[0][0],'/studio/api/me'); assert.equal(calls[1][0],'/studio/api/services/requests');
  assert.equal(calls[1][1].headers['X-CSRF-Token'],token); assert.equal(calls[1][1].credentials,'same-origin');
  const body=JSON.parse(calls[1][1].body); assert.equal(body.service_key,'store.setup');
  assert.equal(body.payload.name,'متجر تجريبي'); assert.equal(body.payload.currency,'YER');
  assert.equal('customer_user_id' in body,false); assert.equal('status' in body,false);
});
test('never posts when unauthenticated or csrf is missing', async () => {
  for (const session of [json({},401),json({csrfToken:'invalid'})]) {
    let calls=0; await assert.rejects(submitStorePreviewDraft(form(),async()=>{calls++;return session;})); assert.equal(calls,1);
  }
});
test('does not retry an uncertain submission outcome', async () => {
  let calls=0;
  await assert.rejects(submitStorePreviewDraft(form(),async()=>{ if (++calls===1) return json({csrfToken:token}); throw new Error('network'); }),/submission_outcome_unknown/);
  assert.equal(calls,2);
});
test('rejects unexpected server response without claiming success', async () => {
  let calls=0;
  await assert.rejects(submitStorePreviewDraft(form(),async()=>++calls===1?json({csrfToken:token}):json({request:{id:'r1',status:'paid'}})),/submission_outcome_unknown/);
});

test('treats server errors after posting as uncertain, without retrying', async () => {
  let calls=0;
  await assert.rejects(submitStorePreviewDraft(form(),async()=>++calls===1?json({csrfToken:token}):json({error:'internal'},500)),/submission_outcome_unknown/);
  assert.equal(calls,2);
});
