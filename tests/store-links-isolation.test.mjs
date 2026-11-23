import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
let DatabaseSync;try {({DatabaseSync}=await import('node:sqlite'));}catch{}
// Synthetic SQLite and mocked commerce binding; not a live D1, commerce session or CSRF test.
for (const modulePath of [
 '../infrastructure/cloudflare/workers/qabs-digital-portal-staging/store-links.mjs',
 '../infrastructure/cloudflare/workers/qabs-recovered-dashboard-staging-20261110/dashboard/store-links.mjs',
 '../infrastructure/cloudflare/workers/qabs-commerce-reference-preview/store-links.mjs',
]) test(`store association requires owner and verified commerce session: ${modulePath}`,{skip:!DatabaseSync},async()=>{
 const {storeLinksRoute}=await import(modulePath),db=new DatabaseSync(':memory:');
 try {
  db.exec(`CREATE TABLE projects(id TEXT PRIMARY KEY,workspace_id TEXT,owner_id TEXT,type TEXT,status TEXT,revision INTEGER,name TEXT,updated_at TEXT);
 CREATE TABLE project_memberships(workspace_id TEXT,user_id TEXT,role TEXT,display_name TEXT,status TEXT);
 CREATE TABLE project_store_links(project_id TEXT PRIMARY KEY,studio_owner_id TEXT,store_id TEXT,status TEXT,revision INTEGER,created_at TEXT,updated_at TEXT);`);
  const bound=(sql,args=[])=>({bind(...p){return bound(sql,p)},async first(){return db.prepare(sql).get(...args)||null},async all(){return{results:db.prepare(sql).all(...args)}}});
  const a=randomUUID(),b=randomUUID(),wa=randomUUID(),wb=randomUUID(),pa=randomUUID(),pb=randomUUID(),sa=randomUUID(),sb=randomUUID();
  for(const [u,w,p] of [[a,wa,pa],[b,wb,pb]]){
   db.prepare('INSERT INTO projects VALUES(?,?,?,?,?,?,?,?)').run(p,w,u,'store','active',3,'Project','now');
   db.prepare('INSERT INTO project_memberships VALUES(?,?,?,?,?)').run(w,u,'owner','Owner','active');
  }
  const sessionA='a'.repeat(64),sessionB='b'.repeat(64);
  const env={APP_ORIGIN:'https://preview.example.test',DB:{prepare:s=>bound(s)},COMMERCE:{async fetch(req){const cookie=req.headers.get('cookie');const stores=cookie===`qs_session=${sessionA}`?[{id:sa,name:'A',slug:'a',status:'active'}]:cookie===`qs_session=${sessionB}`?[{id:sb,name:'B',slug:'b',status:'active'}]:[];return Response.json({stores});}}};
  const invoke=async(user,project,action,body,session=sessionA,origin=env.APP_ORIGIN)=>{const path=action?`/api/store-workspace/${project}/${action}`:'/api/store-workspace';const headers={origin,...(session?{cookie:`qs_session=${session}`}:{})};const req=new Request(env.APP_ORIGIN+path,{method:action?'POST':'GET',headers});const h={user:async()=>({id:user}),json:(v,status=200)=>({v,status}),read:async()=>body,rate:async()=>{}};return storeLinksRoute(req,env,path,h);};
  const data=(store,rev=0,confirm=true)=>({store_id:store,project_revision:3,link_revision:rev,confirm});
  await assert.rejects(invoke(a,pa,'link',data(sa),''),e=>e.status===401);
  await assert.rejects(invoke(a,pa,'link',data(sb)),e=>e.status===404);
  await assert.rejects(invoke(b,pa,'link',data(sa),sessionA),e=>e.status===404);
  await assert.rejects(invoke(a,pa,'link',data(sa,0,false)),e=>e.message==='explicit_confirmation_required');
  await assert.rejects(invoke(a,pa,'link',data(sa),sessionA,'https://other.example'),e=>e.status===403);
  const created=await invoke(a,pa,'link',data(sa));assert.equal(created.status,201);assert.equal(created.v.link_revision,1);
  const replay=await invoke(a,pa,'link',data(sa));assert.equal(replay.v.replayed,true);
  const state=(await invoke(a,null,null,null)).v;assert.equal(state.projects[0].link_verified,true);assert.equal(state.accounts_merged,false);assert.equal(state.publication_activated,false);assert.equal(state.payments_activated,false);
  await assert.rejects(invoke(a,pa,'unlink',data(sa,0)),e=>e.status===409);
  await assert.rejects(invoke(a,pa,'unlink',data(sa,1),sessionB),e=>e.status===404);
  const removed=await invoke(a,pa,'unlink',data(sa,1));assert.equal(removed.v.status,'unlinked');assert.equal(removed.v.link_revision,2);
  assert.equal(db.prepare('SELECT count(*) n FROM projects').get().n,2);
 } finally {db.close()}
});
