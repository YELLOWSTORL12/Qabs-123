import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { validGuestWorkspace } from '../infrastructure/cloudflare/worker-template/src/guestPreviewWorkspace.mjs';
import worker from '../infrastructure/cloudflare/worker-template/src/index.mjs';
const host='qabs-portal-ui-preview-20261204.httpsstagingqabs1store.workers.dev', origin='https://'+host;
const store={id:'11111111-1111-4111-8111-111111111111',name:'متجر تجريبي',country:'اليمن',currency:'YER',products:[{id:'22222222-2222-4222-8222-222222222222',name:'منتج تجريبي',priceMinor:200}]};
test('guest staging sessions isolate and persist bounded demo data',async()=>{
  const sqlite=new DatabaseSync(':memory:');
  sqlite.exec('CREATE TABLE qabs_guest_preview_workspaces(token_hash TEXT PRIMARY KEY,ip_hash TEXT NOT NULL,data_json TEXT NOT NULL,revision INTEGER NOT NULL,expires_at INTEGER NOT NULL,last_write_ms INTEGER NOT NULL)');
  const DB={prepare(sql){return {bind(...args){const q=sqlite.prepare(sql);return {first:async()=>q.get(...args)??null,run:async()=>q.run(...args)}}}}};
  const env={APP_ENV:'preview',APP_ORIGIN:origin,ACCOUNT_SECURITY_KEY:'unit-test-secret',DB};
  const send=(path,{method='GET',cookie='',body,site=origin,ip='192.0.2.1',customEnv=env}={})=>worker.fetch(new Request(origin+path,{method,headers:{'cf-connecting-ip':ip,...(cookie?{cookie}:{}),...(method!=='GET'?{origin:site}:{}),...(body?{'content-type':'application/json'}:{})},...(body?{body:JSON.stringify(body)}:{})}),customEnv);
  assert.equal((await send('/preview-guest/session',{method:'POST',site:'https://evil.test'})).status,403);
  assert.equal((await send('/preview-guest/session',{method:'POST',customEnv:{...env,APP_ENV:'production'}})).status,404);
  const one=await send('/preview-guest/session',{method:'POST'}); assert.equal(one.status,201);
  const cookie=one.headers.get('set-cookie').split(';')[0]; assert.match(one.headers.get('set-cookie'),/HttpOnly; SameSite=Strict/);
  assert.notEqual(sqlite.prepare('SELECT token_hash FROM qabs_guest_preview_workspaces').get().token_hash,cookie.split('=')[1]);
  const a=await send('/preview-guest/workspace',{method:'PUT',cookie,body:{revision:0,workspace:{stores:[store]}}}); assert.equal(a.status,200);
  const read=await send('/preview-guest/workspace',{cookie}); assert.deepEqual((await read.json()).workspace.stores,[store]);
  assert.equal((await send('/preview-guest/workspace',{method:'PUT',cookie,body:{revision:0,workspace:{stores:[]}}})).status,409);
  assert.equal((await send('/preview-guest/workspace',{method:'PUT',cookie,body:{revision:1,workspace:{stores:[{...store,paid:true}]}}})).status,400);
  const two=await send('/preview-guest/session',{method:'POST'}); const cookieB=two.headers.get('set-cookie').split(';')[0];
  assert.deepEqual((await (await send('/preview-guest/workspace',{cookie:cookieB})).json()).workspace.stores,[]);
  assert.equal((await send('/preview-guest/workspace')).status,401);
  for(let i=0;i<3;i++) assert.equal((await send('/preview-guest/session',{method:'POST'})).status,201);
  assert.equal((await send('/preview-guest/session',{method:'POST'})).status,503);
  assert.equal(validGuestWorkspace({stores:[{...store,products:[...store.products,store.products[0]]}]}),false);
  sqlite.prepare('UPDATE qabs_guest_preview_workspaces SET last_write_ms=0').run();
  const setupDraft={schemaVersion:1,name:'متجر تجريبي',description:'',designNotes:'',country:'اليمن',kind:'متجر إلكتروني',design:'قالب جاهز',domain:null,currency:'YER',products:['منتجات رقمية'],sources:['Alibaba'],payment:['بوابة قبس'],shipping:['DHL']};
  const saved=await send('/preview-guest/workspace',{method:'PUT',cookie,body:{revision:1,workspace:{stores:[{...store,setupDraft}]}}});
  assert.equal(saved.status,200);
  const loaded=await (await send('/preview-guest/workspace',{cookie})).json();
  assert.deepEqual(loaded.workspace.stores[0].setupDraft,setupDraft);
  sqlite.prepare('UPDATE qabs_guest_preview_workspaces SET last_write_ms=0').run();
  const withTemplate={...store,setupDraft,templateId:'tpl_specialty_cafe'};
  const updated=await send('/preview-guest/workspace',{method:'PUT',cookie,body:{revision:2,workspace:{stores:[withTemplate]}}});
  assert.equal(updated.status,200);
  const afterReload=await (await send('/preview-guest/workspace',{cookie})).json();
  assert.equal(afterReload.workspace.stores[0].templateId,'tpl_specialty_cafe');
  assert.equal((await send('/preview-guest/workspace',{method:'PUT',cookie,body:{revision:3,workspace:{stores:[{...withTemplate,templateId:'unknown'}]}}})).status,400);
  assert.equal((await (await send('/preview-guest/workspace',{cookie:cookieB})).json()).workspace.stores.length,0);

  assert.equal((await send('/preview-guest/session',{method:'DELETE',cookie,site:'https://evil.test'})).status,403);
  assert.equal((await send('/preview-guest/session',{method:'DELETE',cookie})).status,200);
  assert.equal((await send('/preview-guest/workspace',{cookie})).status,401);
  assert.equal((await (await send('/preview-guest/workspace',{cookie:cookieB})).json()).workspace.stores.length,0);
  sqlite.close();
});
test('legacy demo data stays valid and inventory and simulated orders stay bounded',()=>{
  assert.equal(validGuestWorkspace({stores:[store]}),true);
  const next={...store,products:[{...store.products[0],quantity:8}],orders:[{id:'33333333-3333-4333-8333-333333333333',productId:store.products[0].id,productName:'منتج تجريبي',quantity:2,unitPriceMinor:200,status:'new',createdAt:'2026-12-11T00:00:00.000Z'}]};
  assert.equal(validGuestWorkspace({stores:[next]}),true);
  assert.equal(validGuestWorkspace({stores:[{...next,products:[{...next.products[0],quantity:-1}]}]}),false);
  assert.equal(validGuestWorkspace({stores:[{...next,orders:[{...next.orders[0],status:'paid'}]}]}),false);
  assert.equal(validGuestWorkspace({stores:[{...next,orders:[{...next.orders[0],customerEmail:'secret@example.com'}]}]}),false);
});

test('optional setup drafts preserve unpriced choices and reject fake entitlements',()=>{
  const setupDraft={schemaVersion:1,name:'متجر تجريبي',description:'',designNotes:'',country:'اليمن',kind:'متجر إلكتروني',design:'قالب جاهز',domain:null,currency:'YER',products:['منتجات رقمية'],sources:['Alibaba'],payment:['بوابة قبس'],shipping:['DHL']};
  const extended={...store,setupDraft};
  assert.equal(validGuestWorkspace({stores:[extended]}),true);
  assert.equal(validGuestWorkspace({stores:[{...store,setupDraft:{...setupDraft,paid:true}}]}),false);
  assert.equal(validGuestWorkspace({stores:[{...store,setupDraft:{...setupDraft,payment:['مزود وهمي']}}]}),false);
  assert.equal(validGuestWorkspace({stores:[{...store,setupDraft:{...setupDraft,shipping:['DHL','DHL']}}]}),false);
  assert.equal(validGuestWorkspace({stores:[{...store,setupDraft:{...setupDraft,description:'x'.repeat(1201)}}]}),false);
});

test('template selection accepts only QABS preset IDs without affecting old stores',()=>{
  for (const templateId of ['tpl_luxury_royal','tpl_aqua_modern','tpl_minimal_fashion','tpl_tech_dark','tpl_specialty_cafe']) assert.equal(validGuestWorkspace({stores:[{...store,templateId}]}),true);
  for (const templateId of ['',null,{},'../../x','tpl_unknown']) assert.equal(validGuestWorkspace({stores:[{...store,templateId}]}),false);
  assert.equal(validGuestWorkspace({stores:[store]}),true);
});
