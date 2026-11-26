import { NATIVE_TABLES as TABLES, ensureStandaloneStoreSchema, standaloneVisibleStore } from './store-schema.mjs';
import { currentUser } from './auth.mjs';
import { isSameOriginMutation } from './request-security.mjs';
import { ensureSchema, tenantFor, audit } from './platform.mjs';


const HEADERS={'content-type':'application/json; charset=utf-8','cache-control':'no-store'};
const WRITE_ROLES=new Set(['owner','admin','operations']);
const json=(data,status=200)=>new Response(JSON.stringify(data),{status,headers:HEADERS});
const id=(p)=>p+'_'+crypto.randomUUID().replaceAll('-','');
const now=()=>new Date().toISOString();
const str=(v,n)=>typeof v==='string'&&v.trim()&&v.trim().length<=n?v.trim():null;
async function readBody(req){try{const v=await req.json();return v&&typeof v==='object'&&!Array.isArray(v)?v:null}catch{return null}}
async function schema(db){for(const sql of TABLES)await db.prepare(sql).run()}
async function store(db,tenant,storeId,user){return db.prepare("SELECT id FROM staging_stores WHERE id=?1 AND tenant_id=?2 AND EXISTS (SELECT 1 FROM staging_store_access a WHERE a.store_id=staging_stores.id AND a.tenant_id=staging_stores.tenant_id AND a.user_id=?3 AND (a.role='owner' OR (a.role='staff' AND ?4=1)))").bind(storeId,tenant,user.id,user.roles?.includes('store_staff')?1:0).first()}
async function log(db,tenant,storeId,user,action,type,rid,meta={}){await db.prepare('INSERT INTO native_store_audit_events(id,tenant_id,store_id,actor_id,action,resource_type,resource_id,metadata_json,created_at) VALUES(?1,?2,?3,?4,?5,?6,?7,?8,?9)').bind(id('evt'),tenant,storeId,user,action,type,rid||null,JSON.stringify(meta),now()).run()}
function page(url){const limit=Math.min(Math.max(Number(url.searchParams.get('limit')||25),1),100);const offset=Math.max(Number(url.searchParams.get('offset')||0),0);return {limit,offset}}
export async function nativeStoreCommerceRoute(request,env,url){
 if(!url.pathname.startsWith('/api/native-commerce/'))return null;
 // The legacy binding is retained temporarily for existing unit/runtime fixtures.
 // It must be prohibited by the deployment guard before release.
 const splitMode=Boolean(env.AUTH_DB || env.SERVICES_DB || env.STORES_DB);
 const authDb=splitMode?env.AUTH_DB:env.DB, servicesDb=splitMode?env.SERVICES_DB:env.DB, storeDb=splitMode?env.STORES_DB:env.DB;
 if(!authDb||!servicesDb||!storeDb)return json({error:'DATABASE_UNAVAILABLE'},503);
 if(!isSameOriginMutation(request))return json({error:'ORIGIN_NOT_ALLOWED'},403);
 try{
  const user=await currentUser(authDb,request);if(!user)return json({error:'AUTH_REQUIRED'},401);
  await ensureSchema(servicesDb);
  if(env.STORES_DB) await ensureStandaloneStoreSchema(storeDb); else await schema(storeDb);
  const member=await tenantFor(servicesDb,user);if(!member)return json({error:'TENANT_UNAVAILABLE'},503);
  const tenant=member.tenant_id,parts=url.pathname.split('/').filter(Boolean),storeId=decodeURIComponent(parts[3]||'');
  if(parts[2]==='stores'&&parts.length===3&&request.method==='GET'){
   const result=await storeDb.prepare('SELECT id,name,slug,status,created_at FROM staging_stores WHERE tenant_id=?1 AND EXISTS (SELECT 1 FROM staging_store_access a WHERE a.store_id=staging_stores.id AND a.tenant_id=staging_stores.tenant_id AND a.user_id=?4 AND (a.role = \'owner\' OR (a.role = \'staff\' AND ?5=1))) ORDER BY created_at DESC LIMIT ?2 OFFSET ?3').bind(tenant,page(url).limit,page(url).offset,user.id,user.roles?.includes('store_staff')?1:0).all();
   return json({stores:result.results||[]});
  }
  if(parts[2]!=='stores'||!storeId)return json({error:'NOT_FOUND'},404);
  if(!(env.STORES_DB ? await standaloneVisibleStore(storeDb,tenant,storeId,user) : await store(storeDb,tenant,storeId,user)))return json({error:'NOT_FOUND'},404);
  const mutation = !['GET', 'HEAD', 'OPTIONS'].includes(request.method.toUpperCase());
  if(mutation&&!WRITE_ROLES.has(member.role)) {
   const access=await storeDb.prepare('SELECT role FROM staging_store_access WHERE store_id=?1 AND tenant_id=?2 AND user_id=?3').bind(storeId,tenant,user.id).first();
   if(access?.role!=='staff' || !user.roles?.includes('store_staff'))return json({error:'FORBIDDEN'},403);
  }
  const resource=parts[4]||'';
  if(resource==='products'&&request.method==='GET'){
   const {limit,offset}=page(url);const q=str(url.searchParams.get('q'),100);
   const result=await storeDb.prepare("SELECT id,title,description,status,revision,created_at,updated_at FROM native_store_products WHERE tenant_id=?1 AND store_id=?2 AND (?3 IS NULL OR title LIKE '%'||?3||'%') ORDER BY updated_at DESC LIMIT ?4 OFFSET ?5").bind(tenant,storeId,q,limit,offset).all();
   return json({products:result.results||[],limit,offset});
  }
  if(resource==='products'&&request.method==='POST'){
   const b=await readBody(request),title=str(b?.title,180),description=typeof b?.description==='string'?b.description.slice(0,5000):'';
   if(!title)return json({error:'INVALID_PRODUCT'},400);
   const suppliedKey=str(request.headers.get('idempotency-key'),120);if(!suppliedKey)return json({error:'IDEMPOTENCY_KEY_REQUIRED'},400);
   // Scope replay responses to the store so another store in this tenant cannot retrieve them.
   const key=JSON.stringify([storeId,suppliedKey]);
   const old=await storeDb.prepare('SELECT operation,response_json FROM native_store_idempotency WHERE tenant_id=?1 AND key=?2').bind(tenant,key).first();
   if(old)return old.operation==='product.create'?new Response(old.response_json,{status:200,headers:HEADERS}):json({error:'IDEMPOTENCY_CONFLICT'},409);
   const productId=id('prd'),ts=now(),response={product:{id:productId,title,description,status:'draft',revision:1,created_at:ts,updated_at:ts}};
   await storeDb.batch([
    storeDb.prepare("INSERT INTO native_store_products(id,tenant_id,store_id,title,description,status,revision,created_at,updated_at) VALUES(?1,?2,?3,?4,?5,'draft',1,?6,?6)").bind(productId,tenant,storeId,title,description,ts),
    storeDb.prepare('INSERT INTO native_store_idempotency(tenant_id,key,operation,response_json,created_at) VALUES(?1,?2,?3,?4,?5)').bind(tenant,key,'product.create',JSON.stringify(response),ts),
    storeDb.prepare('INSERT INTO native_store_audit_events(id,tenant_id,store_id,actor_id,action,resource_type,resource_id,metadata_json,created_at) VALUES(?1,?2,?3,?4,?5,?6,?7,?8,?9)').bind(id('evt'),tenant,storeId,user.id,'product.created','product',productId,JSON.stringify({status:'draft'}),ts)
   ]);
   return json(response,201);
  }
  const productId=parts[5]||'';
  if(resource==='products'&&productId&&request.method==='PATCH'){
   const b=await readBody(request),title=str(b?.title,180),description=typeof b?.description==='string'?b.description.slice(0,5000):null,status=str(b?.status,20),revision=Number(b?.revision);
   if(!Number.isInteger(revision)||revision<1||(!title&&description===null&&!['draft','active','archived'].includes(status)))return json({error:'INVALID_PRODUCT_UPDATE'},400);
   const existing=await storeDb.prepare('SELECT id FROM native_store_products WHERE id=?1 AND tenant_id=?2 AND store_id=?3').bind(productId,tenant,storeId).first();if(!existing)return json({error:'NOT_FOUND'},404);
   const updated=await storeDb.prepare("UPDATE native_store_products SET title=COALESCE(?1,title),description=COALESCE(?2,description),status=COALESCE(?3,status),revision=revision+1,updated_at=?4 WHERE id=?5 AND tenant_id=?6 AND store_id=?7 AND revision=?8").bind(title,description,status,now(),productId,tenant,storeId,revision).run();
   if(!updated.meta?.changes)return json({error:'REVISION_CONFLICT'},409);
   await log(storeDb,tenant,storeId,user.id,'product.updated','product',productId,{revision:revision+1});
   const product=await storeDb.prepare('SELECT id,title,description,status,revision,created_at,updated_at FROM native_store_products WHERE id=?1 AND tenant_id=?2 AND store_id=?3').bind(productId,tenant,storeId).first();return json({product});
  }
  if(resource==='variants'&&request.method==='GET'){
   const productId=str(url.searchParams.get('product_id'),100);
   const result=await storeDb.prepare('SELECT id,product_id,sku,price_cents,currency,revision,created_at,updated_at FROM native_store_variants WHERE tenant_id=?1 AND store_id=?2 AND (?3 IS NULL OR product_id=?3) ORDER BY created_at DESC LIMIT 100').bind(tenant,storeId,productId).all();
   return json({variants:result.results||[]});
  }
  if(resource==='variants'&&request.method==='POST'){
   const b=await readBody(request),productId=str(b?.product_id,100),sku=str(b?.sku,80),price=Number(b?.price_cents),currency=str(b?.currency||'USD',3)?.toUpperCase();
   if(!productId||!sku||!Number.isSafeInteger(price)||price<0||!currency||! /^[A-Z]{3}$/.test(currency))return json({error:'INVALID_VARIANT'},400);
   const product=await storeDb.prepare('SELECT id FROM native_store_products WHERE id=?1 AND tenant_id=?2 AND store_id=?3').bind(productId,tenant,storeId).first();if(!product)return json({error:'NOT_FOUND'},404);
   const variantId=id('var'),ts=now();try{await storeDb.prepare('INSERT INTO native_store_variants(id,tenant_id,store_id,product_id,sku,price_cents,currency,revision,created_at,updated_at) VALUES(?1,?2,?3,?4,?5,?6,?7,1,?8,?8)').bind(variantId,tenant,storeId,productId,sku,price,currency,ts).run()}catch(e){if(String(e?.message||e).toLowerCase().includes('unique'))return json({error:'SKU_EXISTS'},409);throw e}
   await log(storeDb,tenant,storeId,user.id,'variant.created','variant',variantId,{productId});return json({variant:{id:variantId,product_id:productId,sku,price_cents:price,currency,revision:1}},201);
  }
  if(resource==='customers'&&request.method==='GET'){
   const {limit,offset}=page(url);const result=await storeDb.prepare('SELECT id,email,name,created_at,updated_at FROM native_store_customers WHERE tenant_id=?1 AND store_id=?2 ORDER BY created_at DESC LIMIT ?3 OFFSET ?4').bind(tenant,storeId,limit,offset).all();return json({customers:result.results||[],limit,offset});
  }
  if(resource==='customers'&&request.method==='POST'){
   const b=await readBody(request),email=str(b?.email,254)?.toLowerCase(),name=str(b?.name||'',160)||'';if(!email||! /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))return json({error:'INVALID_CUSTOMER'},400);
   const customerId=id('cus'),ts=now();try{await storeDb.prepare('INSERT INTO native_store_customers(id,tenant_id,store_id,email,name,created_at,updated_at) VALUES(?1,?2,?3,?4,?5,?6,?6)').bind(customerId,tenant,storeId,email,name,ts).run()}catch(e){if(String(e?.message||e).toLowerCase().includes('unique'))return json({error:'CUSTOMER_EXISTS'},409);throw e}
   await log(storeDb,tenant,storeId,user.id,'customer.created','customer',customerId);return json({customer:{id:customerId,email,name,created_at:ts,updated_at:ts}},201);
  }
  if(resource==='orders'&&request.method==='GET'){
   const {limit,offset}=page(url);const result=await storeDb.prepare('SELECT id,customer_id,status,payment_status,total_cents,currency,revision,created_at,updated_at FROM native_store_orders WHERE tenant_id=?1 AND store_id=?2 ORDER BY created_at DESC LIMIT ?3 OFFSET ?4').bind(tenant,storeId,limit,offset).all();return json({orders:result.results||[],limit,offset,paymentsEnabled:false});
  }
  if(resource==='orders'&&request.method==='POST'){
   const b=await readBody(request),total=Number(b?.total_cents),currency=str(b?.currency,3)?.toUpperCase();if(!Number.isSafeInteger(total)||total<0||!currency||! /^[A-Z]{3}$/.test(currency))return json({error:'INVALID_ORDER'},400);
   const orderId=id('ord'),ts=now();await storeDb.prepare("INSERT INTO native_store_orders(id,tenant_id,store_id,status,payment_status,total_cents,currency,created_at,updated_at) VALUES(?1,?2,?3,'pending','unpaid',?4,?5,?6,?6)").bind(orderId,tenant,storeId,total,currency,ts).run();
   await log(storeDb,tenant,storeId,user.id,'order.created','order',orderId,{paymentEnabled:false});return json({order:{id:orderId,status:'pending',payment_status:'unpaid',total_cents:total,currency,revision:1},paymentsEnabled:false},201);
  }
  const orderId=parts[5]||'';
  if(resource==='orders'&&orderId&&request.method==='PATCH'){
   const b=await readBody(request),status=str(b?.status,20),revision=Number(b?.revision);
   if(!['pending','processing','fulfilled','cancelled'].includes(status)||!Number.isInteger(revision)||revision<1)return json({error:'INVALID_ORDER_UPDATE'},400);
   const existing=await storeDb.prepare('SELECT id FROM native_store_orders WHERE id=?1 AND tenant_id=?2 AND store_id=?3').bind(orderId,tenant,storeId).first();if(!existing)return json({error:'NOT_FOUND'},404);
   const changed=await storeDb.prepare('UPDATE native_store_orders SET status=?1,revision=revision+1,updated_at=?2 WHERE id=?3 AND tenant_id=?4 AND store_id=?5 AND revision=?6').bind(status,now(),orderId,tenant,storeId,revision).run();
   if(!changed.meta?.changes)return json({error:'REVISION_CONFLICT'},409);
   await log(storeDb,tenant,storeId,user.id,'order.status.updated','order',orderId,{status,revision:revision+1,paymentEnabled:false});
   const order=await storeDb.prepare('SELECT id,customer_id,status,payment_status,total_cents,currency,revision,created_at,updated_at FROM native_store_orders WHERE id=?1 AND tenant_id=?2 AND store_id=?3').bind(orderId,tenant,storeId).first();return json({order,paymentsEnabled:false});
  }
  if(resource==='inventory'&&request.method==='GET'){
   const result=await storeDb.prepare('SELECT l.location_id,l.variant_id,l.quantity,l.revision,l.updated_at FROM native_inventory_levels l WHERE l.tenant_id=?1 AND l.store_id=?2 ORDER BY l.updated_at DESC LIMIT 100').bind(tenant,storeId).all();return json({levels:result.results||[]});
  }
  if(resource==='inventory'&&parts[5]==='initialize'&&parts.length===6&&request.method==='POST'){
   const b=await readBody(request),variantId=str(b?.variant_id,100),locationId=str(b?.location_id,100);
   if(!variantId||!locationId)return json({error:'INVALID_INVENTORY_LEVEL'},400);
   const variant=await storeDb.prepare('SELECT id FROM native_store_variants WHERE id=?1 AND tenant_id=?2 AND store_id=?3').bind(variantId,tenant,storeId).first();
   const location=await storeDb.prepare('SELECT id FROM native_inventory_locations WHERE id=?1 AND tenant_id=?2 AND store_id=?3').bind(locationId,tenant,storeId).first();
   if(!variant||!location)return json({error:'NOT_FOUND'},404);
   const ts=now();
   try{await storeDb.batch([
    storeDb.prepare('INSERT INTO native_inventory_levels(tenant_id,store_id,location_id,variant_id,quantity,revision,updated_at) VALUES(?1,?2,?3,?4,0,1,?5)').bind(tenant,storeId,locationId,variantId,ts),
    storeDb.prepare('INSERT INTO native_store_audit_events(id,tenant_id,store_id,actor_id,action,resource_type,resource_id,metadata_json,created_at) VALUES(?1,?2,?3,?4,?5,?6,?7,?8,?9)').bind(id('evt'),tenant,storeId,user.id,'inventory.initialized','inventory',variantId,JSON.stringify({location_id:locationId}),ts)
   ]);}catch(e){if(String(e?.message||e).toLowerCase().includes('unique'))return json({error:'INVENTORY_LEVEL_EXISTS'},409);throw e;}
   return json({level:{location_id:locationId,variant_id:variantId,quantity:0,revision:1,updated_at:ts}},201);
  }
  if(resource==='inventory'&&parts.length===5&&request.method==='POST'){
   const b=await readBody(request),variantId=str(b?.variant_id,100),locationId=str(b?.location_id,100),delta=Number(b?.delta),revision=Number(b?.revision);
   if(!variantId||!locationId||!Number.isInteger(delta)||delta===0||Math.abs(delta)>100000||!Number.isInteger(revision)||revision<1)return json({error:'INVALID_INVENTORY_ADJUSTMENT'},400);
   const variant=await storeDb.prepare('SELECT id FROM native_store_variants WHERE id=?1 AND tenant_id=?2 AND store_id=?3').bind(variantId,tenant,storeId).first();const location=await storeDb.prepare('SELECT id FROM native_inventory_locations WHERE id=?1 AND tenant_id=?2 AND store_id=?3').bind(locationId,tenant,storeId).first();if(!variant||!location)return json({error:'NOT_FOUND'},404);
   const changed=await storeDb.prepare('UPDATE native_inventory_levels SET quantity=quantity+?1,revision=revision+1,updated_at=?2 WHERE tenant_id=?3 AND store_id=?4 AND location_id=?5 AND variant_id=?6 AND revision=?7 AND quantity+?1>=0').bind(delta,now(),tenant,storeId,locationId,variantId,revision).run();
   if(!changed.meta?.changes)return json({error:'REVISION_CONFLICT_OR_INSUFFICIENT_STOCK'},409);
   await log(storeDb,tenant,storeId,user.id,'inventory.adjusted','inventory',variantId,{delta,revision:revision+1});return json({ok:true,revision:revision+1});
  }
  if(resource==='fulfillments'&&request.method==='POST'){
   const b=await readBody(request),orderId=str(b?.order_id,100),status=str(b?.status,20),revision=Number(b?.revision),tracking=str(b?.tracking_ref||'',120);
   if(!orderId||!['pending','in_transit','delivered','cancelled'].includes(status)||!Number.isInteger(revision)||revision<1)return json({error:'INVALID_FULFILLMENT'},400);
   const order=await storeDb.prepare('SELECT id FROM native_store_orders WHERE id=?1 AND tenant_id=?2 AND store_id=?3').bind(orderId,tenant,storeId).first();if(!order)return json({error:'NOT_FOUND'},404);
   const fulfillmentId=id('ful');await storeDb.prepare('INSERT INTO native_fulfillments(id,tenant_id,store_id,order_id,status,tracking_ref,revision,created_at,updated_at) VALUES(?1,?2,?3,?4,?5,?6,?7,?8,?8)').bind(fulfillmentId,tenant,storeId,orderId,status,tracking,revision,now()).run();
   await log(storeDb,tenant,storeId,user.id,'fulfillment.created','fulfillment',fulfillmentId,{status});return json({fulfillment:{id:fulfillmentId,order_id:orderId,status,revision}},201);
  }
  if(resource==='locations'&&parts.length===5&&request.method==='GET'){
   const result=await storeDb.prepare('SELECT id,name,created_at FROM native_inventory_locations WHERE tenant_id=?1 AND store_id=?2 ORDER BY name LIMIT 100').bind(tenant,storeId).all();return json({locations:result.results||[]});
  }
  if(resource==='locations'&&parts.length===5&&request.method==='POST'){
   const b=await readBody(request),name=str(b?.name,120);if(!name)return json({error:'INVALID_LOCATION'},400);
   const locationId=id('loc'),ts=now();try{await storeDb.prepare('INSERT INTO native_inventory_locations(id,tenant_id,store_id,name,created_at) VALUES(?1,?2,?3,?4,?5)').bind(locationId,tenant,storeId,name,ts).run();}catch(e){if(String(e?.message||e).toLowerCase().includes('unique'))return json({error:'LOCATION_EXISTS'},409);throw e;}await log(storeDb,tenant,storeId,user.id,'inventory.location.created','location',locationId);return json({location:{id:locationId,name}},201);
  }
  return json({error:'NOT_FOUND'},404);
 }catch(error){return json({error:'NATIVE_COMMERCE_TEMPORARILY_UNAVAILABLE'},500)}
}
