import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {webcrypto} from 'node:crypto';
import {TEST_CATALOG_BODY,TEST_CATALOG_SCRIPT} from '../infrastructure/cloudflare/workers/qabs-isolated-staging-worker-staging/test-catalog-ui.mjs';

// Runs the actual isolated test UI script against fake DOM and fetch. No network,
// real session, Cloudflare D1, payment or publication is involved.
test('catalog editor loads only drafts, saves with revision, and fails closed on conflicts',async()=>{
 class Element {constructor(){this.value='';this.textContent='';this.className='';this.hidden=false;this.disabled=false;this.handlers={};this.options=[]}addEventListener(event,fn){this.handlers[event]=fn}replaceChildren(...items){this.options=items;this.value=items[0]?.value||''}append(item){this.options.push(item)}async fire(event){return this.handlers[event]?.({})}}
 const ids=['store','product','message','store-name','store-slug','create-store','refresh','product-name','description','create-product','sku','price','currency','create-variant','open-edit-product','edit-title','edit-description','save-edit-product','cancel-edit-product','edit-panel'];const nodes=Object.fromEntries(ids.map(id=>[id,new Element()]));nodes['edit-panel'].hidden=true;
 let record={id:'p1',title:'Original',description:'Test only',status:'draft',revision:1};let failConflict=false;const calls=[];
 async function fetch(path,options={}){calls.push({path,method:options.method||'GET',body:options.body});let body;
  if(path==='/api/native-commerce/stores?limit=100')body={stores:[{id:'s1',name:'Store A'}]};
  else if(path==='/api/native-commerce/stores/s1/products?limit=100')body={products:[{id:'p1',title:record.title}]};
  else if(path==='/api/native-commerce/stores/s1/products/p1'&&options.method==='PATCH'){
   if(failConflict)return new Response(JSON.stringify({error:'REVISION_CONFLICT'}),{status:409,headers:{'content-type':'application/json'}});
   const data=JSON.parse(options.body);assert.deepEqual(Object.keys(data).sort(),['description','revision','title']);assert.equal(data.revision,record.revision);record={...record,title:data.title,description:data.description,revision:record.revision+1};body={product:record};
  } else if(path==='/api/native-commerce/stores/s1/products/p1')body={product:record};else throw Error('unexpected request '+path);
  return new Response(JSON.stringify(body),{status:200,headers:{'content-type':'application/json'}});
 }
 const document={getElementById:id=>{assert.ok(nodes[id],id);return nodes[id]},createElement:()=>new Element()};
 const js=TEST_CATALOG_SCRIPT.replace(/^<script>/,'').replace(/<\/script>$/,'');vm.runInNewContext(js,{document,fetch,crypto:webcrypto,console,URLSearchParams});
 for(let i=0;i<50&&nodes.store.disabled;i++)await new Promise(r=>setTimeout(r,0));
 nodes.store.value='s1';await nodes.store.fire('change');nodes.product.value='p1';
 await nodes['open-edit-product'].fire('click');assert.equal(nodes['edit-panel'].hidden,false);assert.equal(nodes['edit-title'].value,'Original');
 nodes['edit-title'].value='<img src=x onerror=alert(1)>';nodes['edit-description'].value='Edited safely';await nodes['save-edit-product'].fire('click');
 assert.equal(record.title,'<img src=x onerror=alert(1)>');assert.equal(record.revision,2);assert.equal(nodes['edit-panel'].hidden,true);assert.equal(nodes.product.options[1].textContent,record.title);
 await nodes['open-edit-product'].fire('click');failConflict=true;await nodes['save-edit-product'].fire('click');assert.equal(nodes['edit-panel'].hidden,true);assert.match(nodes.message.textContent,/تغير المنتج/);
 const before=calls.length;await nodes['save-edit-product'].fire('click');assert.equal(calls.length,before);
 record.status='active';failConflict=false;await nodes['open-edit-product'].fire('click');assert.equal(nodes['edit-panel'].hidden,true);assert.match(nodes.message.textContent,/حالة مسودة فقط/);
 assert.match(TEST_CATALOG_BODY,/لا ينشر المنتج/);assert.doesNotMatch(TEST_CATALOG_SCRIPT,/innerHTML|outerHTML|insertAdjacentHTML/);
});
