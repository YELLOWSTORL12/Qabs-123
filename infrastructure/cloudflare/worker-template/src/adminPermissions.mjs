const STORE_PERMISSION_KEYS=['store.read','store.manage','products.read','products.manage','inventory.read','inventory.manage','orders.read','orders.manage','customers.read','customers.manage','discounts.read','discounts.manage','shipping.read','shipping.manage','domains.read','domains.manage','finance.read','finance.manage','analytics.read','staff.manage'];

export function validateStoreMemberInput(data,{partial=false,normalizeEmail}={}){
  if(!data||typeof data!=='object'||Array.isArray(data))return{ok:false,error:'invalid_json'};
  const email=data.email===undefined&&partial?undefined:normalizeEmail(data.email),role=data.role===undefined&&partial?undefined:data.role,permissions=data.permissions===undefined&&partial?undefined:Array.isArray(data.permissions)?[...new Set(data.permissions)]:null;
  if(email!==undefined&&!email)return{ok:false,error:'invalid_member_email'};
  if(role!==undefined&&role!=='store_staff')return{ok:false,error:'invalid_member_role'};
  if(permissions!==undefined&&((!partial&&!permissions.length)||permissions.some(permission=>!STORE_PERMISSION_KEYS.includes(permission))))return{ok:false,error:'invalid_member_permissions'};
  if(!partial&&(email===undefined||role===undefined||permissions===undefined))return{ok:false,error:'missing_member_fields'};
  if(partial&&email===undefined&&role===undefined&&permissions===undefined)return{ok:false,error:'empty_member_update'};
  return{ok:true,email,role,permissions};
}

export function createStoreMemberHandler({json,readJson,mutationSession,normalizeEmail}){
  const validate=data=>validateStoreMemberInput(data,{normalizeEmail});
  const validatePartial=data=>validateStoreMemberInput(data,{partial:true,normalizeEmail});
  async function requireStoreAdministrator(request,env,storeId){
    const auth=await mutationSession(request,env);if(auth.error)return auth;
    const store=await env.DB.prepare('SELECT id,owner_user_id,name FROM stores WHERE id=?').bind(storeId).first();
    if(!store)return{error:json({error:'store_not_found'},404)};
    const isStoreOwner=store.owner_user_id===auth.row.id;
    const staffPermission=isStoreOwner?null:await env.DB.prepare("SELECT smp.permission_key FROM store_member_permissions smp JOIN store_members sm ON sm.store_id=smp.store_id AND sm.user_id=smp.user_id WHERE smp.store_id=? AND smp.user_id=? AND smp.permission_key='staff.manage'").bind(storeId,auth.row.id).first();
    if(!isStoreOwner&&!staffPermission)return{error:json({error:'staff_management_forbidden'},403)};
    return{row:auth.row,store};
  }
  async function listStoreMembers(env,storeId){
    const [members,permissions]=await Promise.all([
      env.DB.prepare('SELECT sm.store_id,sm.user_id,sm.role,u.email,u.display_name,u.status FROM store_members sm JOIN users u ON u.id=sm.user_id WHERE sm.store_id=? ORDER BY u.display_name,u.email').bind(storeId).all(),
      env.DB.prepare('SELECT user_id,permission_key FROM store_member_permissions WHERE store_id=? ORDER BY user_id,permission_key').bind(storeId).all()
    ]);
    const byUser=new Map();for(const row of permissions.results||[]){const list=byUser.get(row.user_id)||[];list.push(row.permission_key);byUser.set(row.user_id,list);}
    return(members.results||[]).map(member=>({...member,permissions:byUser.get(member.user_id)||[]}));
  }
  return async function handleStoreMembers(request,env,storeId,memberId=null){
    const auth=await requireStoreAdministrator(request,env,storeId);if(auth.error)return auth.error;
    if(request.method==='GET'&&!memberId)return json({members:await listStoreMembers(env,storeId)});
    if(request.method==='POST'&&!memberId){
      const valid=validate(await readJson(request));if(!valid.ok)return json({error:valid.error},400);
      const target=await env.DB.prepare("SELECT id,email,display_name,status FROM users WHERE email=? COLLATE NOCASE").bind(valid.email).first();
      if(!target||target.status!=='active')return json({error:'member_user_not_found'},404);
      if(target.id===auth.store.owner_user_id)return json({error:'store_owner_cannot_be_staff'},409);
      if(await env.DB.prepare('SELECT user_id FROM store_members WHERE store_id=? AND user_id=?').bind(storeId,target.id).first())return json({error:'member_exists'},409);
      const statements=[env.DB.prepare('INSERT INTO store_members(store_id,user_id,role) VALUES(?,?,?)').bind(storeId,target.id,valid.role)];
      for(const permission of valid.permissions)statements.push(env.DB.prepare('INSERT INTO store_member_permissions(store_id,user_id,permission_key,granted_by) VALUES(?,?,?,?)').bind(storeId,target.id,permission,auth.row.id));
      statements.push(env.DB.prepare("INSERT INTO audit_events(id,actor_user_id,action,resource_type,resource_id,outcome,metadata_json) VALUES(?,?,'store.member.add','store_member',?,'success',?)").bind(crypto.randomUUID(),auth.row.id,target.id,JSON.stringify({storeId,permissions:valid.permissions})));
      await env.DB.batch(statements);return json({member:{store_id:storeId,user_id:target.id,role:valid.role,email:target.email,display_name:target.display_name,status:target.status,permissions:valid.permissions}},201);
    }
    if(request.method==='PATCH'&&memberId){
      const valid=validatePartial(await readJson(request));if(!valid.ok)return json({error:valid.error},400);
      const member=await env.DB.prepare('SELECT sm.user_id,sm.role,u.email,u.display_name,u.status FROM store_members sm JOIN users u ON u.id=sm.user_id WHERE sm.store_id=? AND sm.user_id=?').bind(storeId,memberId).first();
      if(!member)return json({error:'member_not_found'},404);if(valid.email!==undefined)return json({error:'member_email_immutable'},400);if(valid.permissions===undefined)return json({error:'member_permissions_required'},400);
      const statements=[env.DB.prepare('DELETE FROM store_member_permissions WHERE store_id=? AND user_id=?').bind(storeId,memberId)];
      for(const permission of valid.permissions)statements.push(env.DB.prepare('INSERT INTO store_member_permissions(store_id,user_id,permission_key,granted_by) VALUES(?,?,?,?)').bind(storeId,memberId,permission,auth.row.id));
      statements.push(env.DB.prepare("INSERT INTO audit_events(id,actor_user_id,action,resource_type,resource_id,outcome,metadata_json) VALUES(?,?,'store.member.permissions.update','store_member',?,'success',?)").bind(crypto.randomUUID(),auth.row.id,memberId,JSON.stringify({storeId,permissions:valid.permissions})));
      await env.DB.batch(statements);return json({member:{store_id:storeId,user_id:member.user_id,role:member.role,email:member.email,display_name:member.display_name,status:member.status,permissions:valid.permissions}});
    }
    if(request.method==='DELETE'&&memberId){
      if(!await env.DB.prepare('SELECT user_id FROM store_members WHERE store_id=? AND user_id=?').bind(storeId,memberId).first())return json({error:'member_not_found'},404);
      await env.DB.batch([env.DB.prepare('DELETE FROM store_member_permissions WHERE store_id=? AND user_id=?').bind(storeId,memberId),env.DB.prepare('DELETE FROM store_members WHERE store_id=? AND user_id=?').bind(storeId,memberId),env.DB.prepare("INSERT INTO audit_events(id,actor_user_id,action,resource_type,resource_id,outcome) VALUES(?,?,'store.member.remove','store_member',?,'success')").bind(crypto.randomUUID(),auth.row.id,memberId)]);
      return json({removed:true});
    }
    return json({error:'method_not_allowed'},405,{Allow:'GET, POST, PATCH, DELETE'});
  };
}
