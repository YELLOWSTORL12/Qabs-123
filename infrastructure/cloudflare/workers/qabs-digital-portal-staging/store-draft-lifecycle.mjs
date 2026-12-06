const UUID=/^[a-f0-9-]{36}$/;
const fail=(h,code,status=400)=>h.fail(code,status);
export async function storeDraftLifecycleRoute(req,env,path,h){
 const submit=path.match(/^\/api\/store-drafts\/([a-f0-9-]{36})\/submit$/);
 const review=path.match(/^\/api\/admin\/store-drafts\/([a-f0-9-]{36})\/review$/);
 const adminQueue=path==='/api/admin/store-reviews';
 if(!submit&&!review&&!adminQueue)return null;
 const {user,json,read,keys,rate,stamp,text}=h,u=await user(req,env);
 if(submit){
  if(req.method!=='POST')return fail(h,'method_not_allowed',405);
  const id=submit[1];if(!UUID.test(id))return fail(h,'store_not_found',404);
  await rate(env,'store-draft-submit:'+u.id,20);
  const draft=await env.DB.prepare('SELECT id FROM store_drafts WHERE id=? AND owner_id=?').bind(id,u.id).first();
  if(!draft)return fail(h,'store_not_found',404);
  const prior=await env.DB.prepare('SELECT status FROM store_draft_lifecycle WHERE draft_id=? AND owner_id=?').bind(id,u.id).first();
  if(prior?.status==='submitted')return json({id,status:'submitted',duplicate:true,published:false});
  if(prior&&prior.status!=='changes_requested')return fail(h,'store_not_submittable',409);
  const time=stamp();
  try{
   const lifecycleWrite=prior
    ? env.DB.prepare("UPDATE store_draft_lifecycle SET status='submitted',submitted_at=?,reviewed_at=NULL,reviewed_by=NULL,review_note='',updated_at=? WHERE draft_id=? AND owner_id=? AND status='changes_requested'").bind(time,time,id,u.id)
    : env.DB.prepare("INSERT INTO store_draft_lifecycle(draft_id,owner_id,status,submitted_at,updated_at) VALUES(?,?,'submitted',?,?)").bind(id,u.id,time,time);
   const results=await env.DB.batch([
    lifecycleWrite,
    env.DB.prepare("INSERT INTO store_draft_lifecycle_events(draft_id,actor_id,action,note,created_at) SELECT ?,?,'submitted','',? WHERE EXISTS(SELECT 1 FROM store_draft_lifecycle WHERE draft_id=? AND owner_id=? AND status='submitted')").bind(id,u.id,time,id,u.id)
   ]);
   if(results[0]?.meta?.changes!==1)throw new Error('store_submission_conflict');
  }catch(error){
   const raced=await env.DB.prepare('SELECT status FROM store_draft_lifecycle WHERE draft_id=? AND owner_id=?').bind(id,u.id).first();
   if(raced?.status==='submitted')return json({id,status:'submitted',duplicate:true,published:false});
   throw error;
  }
  return json({id,status:'submitted',submitted_at:time,published:false},200);
 }
 if(!['admin','owner'].includes(u.role))return fail(h,'admin_required',403);
 if(adminQueue){
  if(req.method!=='GET')return fail(h,'method_not_allowed',405);
  const rows=(await env.DB.prepare("SELECT d.id,d.name,d.template_key,d.owner_id,u.email,l.status,l.submitted_at FROM store_drafts d JOIN store_draft_lifecycle l ON l.draft_id=d.id JOIN users u ON u.id=d.owner_id WHERE l.status='submitted' ORDER BY l.submitted_at ASC,d.id ASC LIMIT 100").all()).results||[];
  return json({reviews:rows,published:false});
 }
 if(req.method!=='POST')return fail(h,'method_not_allowed',405);
 const id=review[1];if(!UUID.test(id))return fail(h,'store_not_found',404);
 const body=keys(await read(req,3000),['action','note']);
 const transitions={approve:'approved',request_changes:'changes_requested',reject:'rejected'};
 const next=transitions[body.action];if(!next)return fail(h,'invalid_review_action');
 const note=text(body.note??'',1000,false);
 if(body.action==='request_changes'&&!note)return fail(h,'review_note_required');
 const current=await env.DB.prepare('SELECT status FROM store_draft_lifecycle WHERE draft_id=?').bind(id).first();
 if(!current)return fail(h,'store_not_found',404);
 if(current.status!=='submitted')return fail(h,'store_not_reviewable',409);
 const time=stamp();
 const results=await env.DB.batch([
  env.DB.prepare("UPDATE store_draft_lifecycle SET status=?,reviewed_at=?,reviewed_by=?,review_note=?,updated_at=? WHERE draft_id=? AND status='submitted'").bind(next,time,u.id,note,time,id),
  env.DB.prepare("INSERT INTO store_draft_lifecycle_events(draft_id,actor_id,action,note,created_at) SELECT ?,?,?,?,? WHERE EXISTS(SELECT 1 FROM store_draft_lifecycle WHERE draft_id=? AND status=? AND reviewed_by=? AND updated_at=?)").bind(id,u.id,next,note,time,id,next,u.id,time)
 ]);
 if(results[0]?.meta?.changes!==1)return fail(h,'store_not_reviewable',409);
 return json({id,status:next,reviewed_at:time,review_note:note,published:false});
}
