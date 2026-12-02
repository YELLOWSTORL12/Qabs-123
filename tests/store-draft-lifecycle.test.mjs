import test from 'node:test';
import assert from 'node:assert/strict';
import { storeDraftLifecycleRoute } from '../infrastructure/cloudflare/workers/qabs-digital-portal-staging/store-draft-lifecycle.mjs';

const draftId='123e4567-e89b-12d3-a456-426614174000';
const request=(path,method='GET',body)=>new Request('https://preview.example.test'+path,{method,headers:body?{'Content-Type':'application/json'}:{},...(body?{body:JSON.stringify(body)}:{})});
function helpers({role='client',id='customer-a',db}={}){
 const calls={rate:[],db:[]};
 const env={DB:db};
 const h={
  user:async()=>({id,role}),
  json:(body,status=200)=>({body,status}),
  fail:(code,status=400)=>{throw Object.assign(new Error(code),{status})},
  read:async req=>req.json(),
  keys:(body,allowed)=>{if(!body||typeof body!=='object'||Array.isArray(body)||Object.keys(body).some(k=>!allowed.includes(k)))throw new Error('invalid_fields');return body},
  rate:async(_env,key,max)=>calls.rate.push({key,max}),
  stamp:()=> '2026-12-02T10:00:00.000Z',
  text:(value,max,required=true)=>{if(typeof value!=='string'||value.length>max||(required&&!value.trim()))throw new Error('invalid_field');return value.trim()}
 };
 return {env,h,calls};
}
function submitDb({prior=null,exists=true}={}){
 const statements=[];
 const DB={
  prepare(sql){
   let values=[];
   return{
    sql,
    get values(){return values},
    bind(...v){values=v;return this},
    async first(){statements.push({sql,values});if(sql.includes('SELECT id FROM store_drafts'))return exists?{id:draftId}:null;if(sql.includes('SELECT status FROM store_draft_lifecycle'))return prior?{status:prior}:null;return null},
    async run(){statements.push({sql,values});return{meta:{changes:1}}}
   };
  },
  async batch(items){for(const item of items)statements.push({sql:item.sql,values:item.values});return items.map(()=>({meta:{changes:1}}))}
 };
 return{DB,statements};
}

test('customer submits only their own existing draft and submission is idempotent',async()=>{
 const {DB,statements}=submitDb();const {env,h,calls}=helpers({db:DB});
 const result=await storeDraftLifecycleRoute(request('/api/store-drafts/'+draftId+'/submit','POST'),env,'/api/store-drafts/'+draftId+'/submit',h);
 assert.equal(result.body.status,'submitted');assert.equal(result.body.published,false);
 assert.match(statements[0].sql,/WHERE id=\? AND owner_id=\?/);assert.deepEqual(statements[0].values,[draftId,'customer-a']);
 assert.equal(statements[2].values[1],'customer-a');assert.match(statements[3].sql,/store_draft_lifecycle_events/);assert.equal(calls.rate.length,1);
});

test('customer cannot submit another owner draft',async()=>{
 const {DB,statements}=submitDb({exists:false});const {env,h}=helpers({db:DB});
 await assert.rejects(()=>storeDraftLifecycleRoute(request('/api/store-drafts/'+draftId+'/submit','POST'),env,'/api/store-drafts/'+draftId+'/submit',h),e=>e.message==='store_not_found'&&e.status===404);
 assert.equal(statements.length,1);
});

test('repeated submission does not create another lifecycle row',async()=>{
 const {DB,statements}=submitDb({prior:'submitted'});const {env,h}=helpers({db:DB});
 const result=await storeDraftLifecycleRoute(request('/api/store-drafts/'+draftId+'/submit','POST'),env,'/api/store-drafts/'+draftId+'/submit',h);
 assert.equal(result.body.duplicate,true);assert.equal(statements.length,2);
});

test('customer may resubmit after requested changes with the prior review cleared',async()=>{
 const {DB,statements}=submitDb({prior:'changes_requested'});const {env,h}=helpers({db:DB});
 const result=await storeDraftLifecycleRoute(request('/api/store-drafts/'+draftId+'/submit','POST'),env,'/api/store-drafts/'+draftId+'/submit',h);
 assert.equal(result.body.status,'submitted');
 assert.match(statements[2].sql,/UPDATE store_draft_lifecycle SET status='submitted'/);
 assert.match(statements[2].sql,/reviewed_by=NULL/);
});
test('only admin can list review queue or review a submitted draft',async()=>{
 const {DB}=submitDb();const {env,h}=helpers({db:DB});
 await assert.rejects(()=>storeDraftLifecycleRoute(request('/api/admin/store-reviews'),env,'/api/admin/store-reviews',h),e=>e.message==='admin_required'&&e.status===403);
});

test('admin review transition is conditional on submitted status and writes an event',async()=>{
 const statements=[];const DB={prepare(sql){let values=[];return{bind(...v){values=v;return this},async first(){statements.push({sql,values});return{status:'submitted'}},async batch(){} }} ,async batch(items){return [{meta:{changes:1}},{meta:{changes:1}}]}};
 const {env,h}=helpers({role:'admin',id:'owner-admin',db:DB});
 const result=await storeDraftLifecycleRoute(request('/api/admin/store-drafts/'+draftId+'/review','POST',{action:'approve',note:'Looks good'}),env,'/api/admin/store-drafts/'+draftId+'/review',h);
 assert.equal(result.body.status,'approved');assert.equal(result.body.published,false);
 assert.match(statements[0].sql,/WHERE draft_id=\?/);
});

test('requesting changes requires a review note',async()=>{
 const DB={prepare(){return{bind(){return this},async first(){return{status:'submitted'}}}}};
 const {env,h}=helpers({role:'admin',db:DB});
 await assert.rejects(()=>storeDraftLifecycleRoute(request('/api/admin/store-drafts/'+draftId+'/review','POST',{action:'request_changes'}),env,'/api/admin/store-drafts/'+draftId+'/review',h),e=>e.message==='review_note_required');
});
