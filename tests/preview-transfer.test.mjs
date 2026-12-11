import test from 'node:test';
import assert from 'node:assert/strict';
import {INTRO_ORIGIN, PORTAL_ORIGIN, READY, DRAFT, serializePreviewDraft, receivePreviewDraft, isPreviewReady} from '../src/utils/preview-transfer.mjs';

const source={};
const form=()=>{const f=new FormData(); f.append('name','متجر تجريبي');f.append('products','منتجات رقمية');f.append('sources','Alibaba');f.append('currency','YER');f.append('payment','بوابة قبس');return f;};
const event=(payload,origin=INTRO_ORIGIN,sender=source)=>({origin,source:sender,data:{type:DRAFT,payload}});

test('draft transfer keeps choices without inventing price or activation',()=>{
  const draft=serializePreviewDraft(form()); const restored=receivePreviewDraft(event(draft),source);
  assert.deepEqual(restored,draft); assert.deepEqual(restored.payment,['بوابة قبس']);
  assert.equal(Object.hasOwn(restored,'paid'),false); assert.equal(Object.hasOwn(restored,'amount'),false);
});
test('rejects other origins, other windows and extra or invalid fields',()=>{
  const p=serializePreviewDraft(form());
  assert.equal(receivePreviewDraft(event(p,'https://example.com'),source),null);
  assert.equal(receivePreviewDraft(event(p,INTRO_ORIGIN,{}),source),null);
  assert.equal(receivePreviewDraft(event({...p,paid:true}),source),null);
  assert.equal(receivePreviewDraft(event({...p,payment:['fake']}),source),null);
  assert.equal(receivePreviewDraft(event({...p,products:['خدمات','خدمات']}),source),null);
});
test('ready handshake accepts only the opened portal and exact origin',()=>{
  assert.equal(isPreviewReady({origin:PORTAL_ORIGIN,source,data:{type:READY}},source),true);
  assert.equal(isPreviewReady({origin:'https://example.com',source,data:{type:READY}},source),false);
  assert.equal(isPreviewReady({origin:PORTAL_ORIGIN,source:{},data:{type:READY}},source),false);
  assert.equal(isPreviewReady({origin:PORTAL_ORIGIN,source,data:{type:READY,extra:1}},source),false);
});
