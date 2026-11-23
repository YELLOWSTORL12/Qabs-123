import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash, randomUUID} from 'node:crypto';

// Isolated in-memory SQLite harness with synthetic tables and fake request context.
// It exercises service-route SQL and authorization, not live D1, cookies or CSRF.
let DatabaseSync;
try { ({DatabaseSync} = await import('node:sqlite')); } catch {}
const canRun = !!DatabaseSync;
const routePath = '../infrastructure/cloudflare/workers/qabs-recovered-dashboard-staging-20261110/dashboard/services-api.mjs';

function makeDb() {
  const db = new DatabaseSync(':memory:');
  db.exec(`
CREATE TABLE project_workspaces(id TEXT PRIMARY KEY,personal_owner_id TEXT UNIQUE,name TEXT,created_at TEXT);
CREATE TABLE project_memberships(workspace_id TEXT,user_id TEXT,display_name TEXT,role TEXT,status TEXT);
CREATE TABLE qs_team(workspace_id TEXT,user_id TEXT,granted_by TEXT,created_at TEXT);
CREATE TABLE qs_requests(id TEXT PRIMARY KEY,formation_id TEXT,workspace_id TEXT,owner_id TEXT,service TEXT,title TEXT,payload TEXT,status TEXT,attempt_id TEXT,payload_hash TEXT,created_at TEXT,updated_at TEXT,revision INTEGER DEFAULT 1,quote TEXT,quote_accepted_at TEXT,delivery TEXT,UNIQUE(owner_id,attempt_id));
CREATE TABLE qs_events(id INTEGER PRIMARY KEY AUTOINCREMENT,request_id TEXT,actor_id TEXT,kind TEXT,detail TEXT,created_at TEXT);
CREATE TABLE qs_messages(id TEXT,request_id TEXT,actor_id TEXT,visibility TEXT,kind TEXT,body TEXT,created_at TEXT);
CREATE TABLE qs_files(id TEXT,request_id TEXT,name TEXT,mime TEXT,bytes INTEGER,sha256 TEXT,created_at TEXT);
CREATE TABLE requests(id TEXT,owner_id TEXT,company_name TEXT,status TEXT,updated_at TEXT);
`);
  const bound = (sql, values=[]) => ({
    bind(...args) { return bound(sql,args); },
    async first() { return db.prepare(sql).get(...values) || null; },
    async all() { return {results:db.prepare(sql).all(...values)}; },
    async run() { return db.prepare(sql).run(...values); },
    execute() { const stmt=db.prepare(sql); return /\bRETURNING\b/i.test(sql) ? {results:stmt.all(...values)} : (stmt.run(...values), {results:[]}); }
  });
  return {db, api:{prepare:sql=>bound(sql),async batch(statements){db.exec('BEGIN');try{const result=statements.map(s=>s.execute());db.exec('COMMIT');return result;}catch(e){db.exec('ROLLBACK');throw e;}}}};
}
function helpers(user) {
 return {u:user,states:['WY'],json:(payload,status=200)=>({payload,status}),fail:(message,status=400)=>{throw Object.assign(new Error(message),{status});},read:async req=>req.json(),keys:(obj,allowed)=>{if(!obj || typeof obj!=='object' || Object.keys(obj).some(k=>!allowed.includes(k))) throw Error('invalid_keys');return obj;},rate:async()=>{},hash:async s=>createHash('sha256').update(s).digest('hex')};
}
async function call(route,db,user,path,method='GET',body) {
 const req=new Request('https://preview.example.test'+path,{method,...(body ? {headers:{'content-type':'application/json'},body:JSON.stringify(body)}:{})});
 return route(req,{DB:db,APP_ORIGIN:'https://preview.example.test'},path.split('?')[0],helpers(user));
}

test('service route isolates owners and explicitly granted execution teams', {skip:!canRun}, async () => {
 const {servicesRoute:route}=await import(routePath), {db,api}=makeDb();
 try {
  const ownerA={id:randomUUID(),role:'client'},ownerB={id:randomUUID(),role:'client'},staff={id:randomUUID(),role:'support'},admin={id:randomUUID(),role:'admin'};
  const wA=randomUUID(),wB=randomUUID();
  const insert=db.prepare('INSERT INTO project_workspaces(id,personal_owner_id,name,created_at) VALUES(?,?,?,?)');
  insert.run(wA,ownerA.id,'A','now');insert.run(wB,ownerB.id,'B','now');
  db.prepare('INSERT INTO qs_team(workspace_id,user_id,granted_by,created_at) VALUES(?,?,?,?)').run(wA,staff.id,admin.id,'now');
  const make=title=>({service:'branding',title,attempt_id:randomUUID(),payload:{brand:title,audience:'Customers',deliverables:'Logo',preferences:''}});
  const createdA=await call(route,api,ownerA,'/api/services/requests','POST',make('A request'));
  const createdB=await call(route,api,ownerB,'/api/services/requests','POST',make('B request'));
  const idA=createdA.payload.request.id,idB=createdB.payload.request.id;
  const oldA=randomUUID(),oldB=randomUUID();
  const insertLegacy=db.prepare('INSERT INTO requests(id,owner_id,company_name,status,updated_at) VALUES(?,?,?,?,?)');
  insertLegacy.run(oldA,ownerA.id,'Old A','draft','2026-11-20');insertLegacy.run(oldB,ownerB.id,'Old B','draft','2026-11-20');
  const ownerList=(await call(route,api,ownerA,'/api/services/requests')).payload;
  assert.equal(ownerList.requests.length,1);
  assert.deepEqual(ownerList.legacyFormation.map(r=>r.id),[oldA]);
  assert.deepEqual((await call(route,api,ownerB,'/api/services/requests')).payload.legacyFormation.map(r=>r.id),[oldB]);
  await assert.rejects(call(route,api,ownerB,`/api/services/requests/${idA}`),e=>e.status===404);
  await assert.rejects(call(route,api,ownerB,'/api/services/execution'),e=>e.status===403);
  await assert.rejects(call(route,api,admin,'/api/services/execution'),e=>e.status===403);
  const queue=(await call(route,api,staff,'/api/services/execution')).payload.requests;
  assert.deepEqual(queue.map(r=>r.id),[idA]);
  await assert.rejects(call(route,api,staff,`/api/services/requests/${idB}`),e=>e.status===404);
  await assert.rejects(call(route,api,ownerA,`/api/services/requests/${idA}/status`,'POST',{revision:1,status:'needs_information',reason:'Denied'}),e=>e.status===403);
  await call(route,api,ownerA,`/api/services/requests/${idA}/submit`,'POST',{revision:1,confirm:true});
  await call(route,api,staff,`/api/services/requests/${idA}/status`,'POST',{revision:2,status:'needs_information',reason:'Need more information'});
  const updated=(await call(route,api,ownerA,`/api/services/requests/${idA}`)).payload;
  assert.equal(updated.request.status,'needs_information');assert.equal(updated.request.revision,3);
  assert.equal(updated.events.at(-1).detail,'Need more information');
  await assert.rejects(call(route,api,staff,`/api/services/requests/${idA}/status`,'POST',{revision:2,status:'rejected',reason:'Stale'}),e=>e.status===409);
  assert.equal((await call(route,api,ownerA,`/api/services/requests/${idA}`)).payload.events.length,3);
  await assert.rejects(call(route,api,ownerB,`/api/services/requests/${idA}/quote`,'POST',{revision:3,amount_cents:1200,currency:'USD',scope:'Scope',external_fees:'Separate',schedule:'After approval'}),e=>e.status===404);
  const issued=await call(route,api,staff,`/api/services/requests/${idA}/quote`,'POST',{revision:3,amount_cents:1200,currency:'USD',scope:'Scope',external_fees:'Separate',schedule:'After approval'});
  assert.equal(issued.payload.payments,false);assert.equal(issued.payload.externalActionPerformed,false);assert.equal(issued.payload.request.status,'quoted');
  await assert.rejects(call(route,api,ownerA,`/api/services/requests/${idA}/accept-quote`,'POST',{revision:4,confirm:false}),e=>e.status===409);
  const accepted=await call(route,api,ownerA,`/api/services/requests/${idA}/accept-quote`,'POST',{revision:4,confirm:true});
  assert.equal(accepted.payload.request.status,'approved');assert.equal(accepted.payload.payments,false);assert.equal(accepted.payload.externalActionPerformed,false);
  await assert.rejects(call(route,api,ownerA,`/api/services/requests/${idA}/accept-quote`,'POST',{revision:4,confirm:true}),e=>e.status===409);
  await call(route,api,staff,`/api/services/requests/${idA}/status`,'POST',{revision:5,status:'in_progress',reason:'Work started'});
  await assert.rejects(call(route,api,ownerB,`/api/services/requests/${idA}/delivery`,'POST',{revision:6,delivery:'Unauthorized'}),e=>e.status===404);
  const delivered=await call(route,api,staff,`/api/services/requests/${idA}/delivery`,'POST',{revision:6,delivery:'Initial deliverables'});
  assert.equal(delivered.payload.request.status,'delivered');assert.equal(delivered.payload.externalActionPerformed,false);
  await call(route,api,ownerA,`/api/services/requests/${idA}/revision`,'POST',{revision:7,reason:'Adjust the layout'});
  await call(route,api,staff,`/api/services/requests/${idA}/status`,'POST',{revision:8,status:'in_progress',reason:'Revision started'});
  await call(route,api,staff,`/api/services/requests/${idA}/delivery`,'POST',{revision:9,delivery:'Revised deliverables'});
  await assert.rejects(call(route,api,ownerA,`/api/services/requests/${idA}/accept`,'POST',{revision:10,confirm:false}),e=>e.status===409);
  const completed=await call(route,api,ownerA,`/api/services/requests/${idA}/accept`,'POST',{revision:10,confirm:true});
  assert.equal(completed.payload.request.status,'completed');assert.equal(completed.payload.payments,false);
  await assert.rejects(call(route,api,ownerA,`/api/services/requests/${idA}/accept`,'POST',{revision:10,confirm:true}),e=>e.status===409);
 } finally {db.close();}
});

test('service messages isolate owners and private team notes', {skip:!canRun}, async () => {
 const {servicesRoute:route}=await import(routePath),{db,api}=makeDb();
 try {
  const owner={id:randomUUID(),role:'client'},other={id:randomUUID(),role:'client'},staff={id:randomUUID(),role:'support'},admin={id:randomUUID(),role:'admin'},workspace=randomUUID();
  db.prepare('INSERT INTO project_workspaces(id,personal_owner_id,name,created_at) VALUES(?,?,?,?)').run(workspace,owner.id,'Owner workspace','now');
  db.prepare('INSERT INTO qs_team(workspace_id,user_id,granted_by,created_at) VALUES(?,?,?,?)').run(workspace,staff.id,admin.id,'now');
  const draft=await call(route,api,owner,'/api/services/requests','POST',{service:'branding',title:'A',attempt_id:randomUUID(),payload:{brand:'A',audience:'Clients',deliverables:'Logo',preferences:''}});
  const p=`/api/services/requests/${draft.payload.request.id}`,post=(u,body)=>call(route,api,u,p+'/messages','POST',body);
  await post(owner,{body:'Question from owner',visibility:'client',kind:'message'});
  await post(staff,{body:'Private team note',visibility:'internal',kind:'message'});
  await post(staff,{body:'Please clarify',visibility:'client',kind:'requirement'});
  await assert.rejects(post(owner,{body:'Cannot post internal',visibility:'internal',kind:'message'}),e=>e.status===403);
  await assert.rejects(post(owner,{body:'Cannot impersonate staff',visibility:'client',kind:'requirement'}),e=>e.status===403);
  await assert.rejects(post(other,{body:'Other tenant',visibility:'client',kind:'message'}),e=>e.status===404);
  await assert.rejects(call(route,api,other,p),e=>e.status===404);
  const own=(await call(route,api,owner,p)).payload.messages;
  assert.deepEqual(own.map(m=>m.body).sort(),['Please clarify','Question from owner']);
  const team=(await call(route,api,staff,p)).payload.messages;
  assert.deepEqual(team.map(m=>m.body).sort(),['Please clarify','Private team note','Question from owner']);
  db.prepare('DELETE FROM qs_team WHERE workspace_id=? AND user_id=?').run(workspace,staff.id);
  await assert.rejects(call(route,api,staff,p),e=>e.status===404);
  await assert.rejects(post(staff,{body:'Revoked',visibility:'client',kind:'message'}),e=>e.status===404);
 } finally {db.close();}
});
