import { currentUser } from './auth.mjs';
import { ensureSchema, tenantFor, audit } from './platform.mjs';

const TABLES = [
  "CREATE TABLE IF NOT EXISTS native_store_products (id TEXT PRIMARY KEY, tenant_id TEXT NOT NULL REFERENCES staging_tenants(id) ON DELETE CASCADE, store_id TEXT NOT NULL REFERENCES staging_stores(id) ON DELETE CASCADE, title TEXT NOT NULL, description TEXT NOT NULL DEFAULT '', status TEXT NOT NULL DEFAULT 'draft' CHECK(status IN ('draft','active','archived')), revision INTEGER NOT NULL DEFAULT 1, created_at TEXT NOT NULL, updated_at TEXT NOT NULL)",
  "CREATE INDEX IF NOT EXISTS idx_native_products_store ON native_store_products(tenant_id,store_id,updated_at DESC)",
  "CREATE TABLE IF NOT EXISTS native_store_variants (id TEXT PRIMARY KEY, tenant_id TEXT NOT NULL REFERENCES staging_tenants(id) ON DELETE CASCADE, store_id TEXT NOT NULL REFERENCES staging_stores(id) ON DELETE CASCADE, product_id TEXT NOT NULL REFERENCES native_store_products(id) ON DELETE CASCADE, sku TEXT NOT NULL, price_cents INTEGER NOT NULL CHECK(price_cents>=0), currency TEXT NOT NULL CHECK(length(currency)=3), revision INTEGER NOT NULL DEFAULT 1, created_at TEXT NOT NULL, updated_at TEXT NOT NULL, UNIQUE(store_id,sku))",
  "CREATE INDEX IF NOT EXISTS idx_native_variants_product ON native_store_variants(tenant_id,store_id,product_id)",
  "CREATE TABLE IF NOT EXISTS native_store_media (id TEXT PRIMARY KEY, tenant_id TEXT NOT NULL REFERENCES staging_tenants(id) ON DELETE CASCADE, store_id TEXT NOT NULL REFERENCES staging_stores(id) ON DELETE CASCADE, product_id TEXT NOT NULL REFERENCES native_store_products(id) ON DELETE CASCADE, object_key TEXT NOT NULL, alt_text TEXT NOT NULL DEFAULT '', created_at TEXT NOT NULL)",
  "CREATE TABLE IF NOT EXISTS native_inventory_locations (id TEXT PRIMARY KEY, tenant_id TEXT NOT NULL REFERENCES staging_tenants(id) ON DELETE CASCADE, store_id TEXT NOT NULL REFERENCES staging_stores(id) ON DELETE CASCADE, name TEXT NOT NULL, created_at TEXT NOT NULL, UNIQUE(store_id,name))",
  "CREATE TABLE IF NOT EXISTS native_inventory_levels (tenant_id TEXT NOT NULL REFERENCES staging_tenants(id) ON DELETE CASCADE, store_id TEXT NOT NULL REFERENCES staging_stores(id) ON DELETE CASCADE, location_id TEXT NOT NULL REFERENCES native_inventory_locations(id) ON DELETE CASCADE, variant_id TEXT NOT NULL REFERENCES native_store_variants(id) ON DELETE CASCADE, quantity INTEGER NOT NULL DEFAULT 0 CHECK(quantity>=0), revision INTEGER NOT NULL DEFAULT 1, updated_at TEXT NOT NULL, PRIMARY KEY(location_id,variant_id))",
  "CREATE TABLE IF NOT EXISTS native_inventory_movements (id TEXT PRIMARY KEY, tenant_id TEXT NOT NULL REFERENCES staging_tenants(id) ON DELETE CASCADE, store_id TEXT NOT NULL REFERENCES staging_stores(id) ON DELETE CASCADE, location_id TEXT NOT NULL REFERENCES native_inventory_locations(id) ON DELETE CASCADE, variant_id TEXT NOT NULL REFERENCES native_store_variants(id) ON DELETE CASCADE, actor_id TEXT NOT NULL REFERENCES staging_users(id) ON DELETE RESTRICT, delta INTEGER NOT NULL, quantity_before INTEGER NOT NULL CHECK(quantity_before>=0), quantity_after INTEGER NOT NULL CHECK(quantity_after>=0), reason TEXT NOT NULL, idempotency_key TEXT NOT NULL, created_at TEXT NOT NULL, UNIQUE(tenant_id,idempotency_key))",
  "CREATE INDEX IF NOT EXISTS idx_native_inventory_movements_store ON native_inventory_movements(tenant_id,store_id,created_at DESC)",
  "CREATE TABLE IF NOT EXISTS native_store_customers (id TEXT PRIMARY KEY, tenant_id TEXT NOT NULL REFERENCES staging_tenants(id) ON DELETE CASCADE, store_id TEXT NOT NULL REFERENCES staging_stores(id) ON DELETE CASCADE, email TEXT NOT NULL, name TEXT NOT NULL DEFAULT '', created_at TEXT NOT NULL, updated_at TEXT NOT NULL, UNIQUE(store_id,email))",
  "CREATE INDEX IF NOT EXISTS idx_native_customers_store ON native_store_customers(tenant_id,store_id,created_at DESC)",
  "CREATE TABLE IF NOT EXISTS native_store_orders (id TEXT PRIMARY KEY, tenant_id TEXT NOT NULL REFERENCES staging_tenants(id) ON DELETE CASCADE, store_id TEXT NOT NULL REFERENCES staging_stores(id) ON DELETE CASCADE, customer_id TEXT REFERENCES native_store_customers(id) ON DELETE SET NULL, status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','processing','fulfilled','cancelled')), payment_status TEXT NOT NULL DEFAULT 'unpaid' CHECK(payment_status IN ('unpaid','not_applicable')), total_cents INTEGER NOT NULL CHECK(total_cents>=0), currency TEXT NOT NULL CHECK(length(currency)=3), revision INTEGER NOT NULL DEFAULT 1, created_at TEXT NOT NULL, updated_at TEXT NOT NULL)",
  "CREATE INDEX IF NOT EXISTS idx_native_orders_store ON native_store_orders(tenant_id,store_id,created_at DESC)",
  "CREATE TABLE IF NOT EXISTS native_store_order_items (id TEXT PRIMARY KEY, tenant_id TEXT NOT NULL REFERENCES staging_tenants(id) ON DELETE CASCADE, store_id TEXT NOT NULL REFERENCES staging_stores(id) ON DELETE CASCADE, order_id TEXT NOT NULL REFERENCES native_store_orders(id) ON DELETE CASCADE, variant_id TEXT REFERENCES native_store_variants(id) ON DELETE SET NULL, title_snapshot TEXT NOT NULL, quantity INTEGER NOT NULL CHECK(quantity>0), unit_price_cents INTEGER NOT NULL CHECK(unit_price_cents>=0))",
  "CREATE TABLE IF NOT EXISTS native_fulfillments (id TEXT PRIMARY KEY, tenant_id TEXT NOT NULL REFERENCES staging_tenants(id) ON DELETE CASCADE, store_id TEXT NOT NULL REFERENCES staging_stores(id) ON DELETE CASCADE, order_id TEXT NOT NULL REFERENCES native_store_orders(id) ON DELETE CASCADE, status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','in_transit','delivered','cancelled')), tracking_ref TEXT, revision INTEGER NOT NULL DEFAULT 1, created_at TEXT NOT NULL, updated_at TEXT NOT NULL)",
  "CREATE TABLE IF NOT EXISTS native_store_audit_events (id TEXT PRIMARY KEY, tenant_id TEXT NOT NULL REFERENCES staging_tenants(id) ON DELETE CASCADE, store_id TEXT NOT NULL REFERENCES staging_stores(id) ON DELETE CASCADE, actor_id TEXT NOT NULL REFERENCES staging_users(id) ON DELETE RESTRICT, action TEXT NOT NULL, resource_type TEXT NOT NULL, resource_id TEXT, metadata_json TEXT NOT NULL, created_at TEXT NOT NULL)",
  "CREATE INDEX IF NOT EXISTS idx_native_audit_store ON native_store_audit_events(tenant_id,store_id,created_at DESC)",
  "CREATE TABLE IF NOT EXISTS native_store_idempotency (tenant_id TEXT NOT NULL REFERENCES staging_tenants(id) ON DELETE CASCADE, key TEXT NOT NULL, operation TEXT NOT NULL, response_json TEXT NOT NULL, created_at TEXT NOT NULL, PRIMARY KEY(tenant_id,key))"
];
const HEADERS={'content-type':'application/json; charset=utf-8','cache-control':'no-store'};
const WRITE_ROLES=new Set(['owner','admin','operations']);
const json=(data,status=200)=>new Response(JSON.stringify(data),{status,headers:HEADERS});
const id=(p)=>p+'_'+crypto.randomUUID().replaceAll('-','');
const now=()=>new Date().toISOString();
const str=(v,n)=>typeof v==='string'&&v.trim()&&v.trim().length<=n?v.trim():null;
async function readBody(req){try{const v=await req.json();return v&&typeof v==='object'&&!Array.isArray(v)?v:null}catch{return null}}
async function schema(db){for(const sql of TABLES)await db.prepare(sql).run()}
async function store(db,tenant,storeId){return db.prepare('SELECT id FROM staging_stores WHERE id=?1 AND tenant_id=?2').bind(storeId,tenant).first()}
async function log(db,tenant,storeId,user,action,type,rid,meta={}){await db.prepare('INSERT INTO native_store_audit_events(id,tenant_id,store_id,actor_id,action,resource_type,resource_id,metadata_json,created_at) VALUES(?1,?2,?3,?4,?5,?6,?7,?8,?9)').bind(id('evt'),tenant,storeId,user,action,type,rid||null,JSON.stringify(meta),now()).run()}
function page(url){const limit=Math.min(Math.max(Number(url.searchParams.get('limit')||25),1),100);const offset=Math.max(Number(url.searchParams.get('offset')||0),0);return {limit,offset}}
export async function nativeStoreCommerceRoute(request,env,url){
 if(!url.pathname.startsWith('/api/native-commerce/'))return null;
 if(!env.DB)return json({error:'DATABASE_UNAVAILABLE'},503);
 const mutation=!['GET','HEAD','OPTIONS'].includes(request.method);
 if(mutation&&request.headers.get('origin')!==new URL(request.url).origin)return json({error:'ORIGIN_NOT_ALLOWED'},403);
 try{
  const user=await currentUser(env.DB,request);if(!user)return json({error:'AUTH_REQUIRED'},401);
  await ensureSchema(env.DB);await schema(env.DB);
  const member=await tenantFor(env.DB,user);if(!member)return json({error:'TENANT_UNAVAILABLE'},503);
  const tenant=member.tenant_id,parts=url.pathname.split('/').filter(Boolean),storeId=decodeURIComponent(parts[3]||'');
  if(parts[2]==='stores'&&parts.length===3&&request.method==='GET'){
   const result=await env.DB.prepare('SELECT id,name,slug,status,created_at FROM staging_stores WHERE tenant_id=?1 ORDER BY created_at DESC LIMIT ?2 OFFSET ?3').bind(tenant,page(url).limit,page(url).offset).all();
   return json({stores:result.results||[]});
  }
  if(parts[2]!=='stores'||!storeId)return json({error:'NOT_FOUND'},404);
  if(!await store(env.DB,tenant,storeId))return json({error:'NOT_FOUND'},404);
  if(mutation&&!WRITE_ROLES.has(member.role))return json({error:'FORBIDDEN'},403);
  const resource=parts[4]||'';
  if(resource==='products'&&request.method==='GET'){
   const {limit,offset}=page(url);const q=str(url.searchParams.get('q'),100);
   const result=await env.DB.prepare("SELECT id,title,description,status,revision,created_at,updated_at FROM native_store_products WHERE tenant_id=?1 AND store_id=?2 AND (?3 IS NULL OR title LIKE '%'||?3||'%') ORDER BY updated_at DESC LIMIT ?4 OFFSET ?5").bind(tenant,storeId,q,limit,offset).all();
   return json({products:result.results||[],limit,offset});
  }
  if(resource==='products'&&request.method==='POST'){
   const b=await readBody(request),title=str(b?.title,180),description=typeof b?.description==='string'?b.description.slice(0,5000):'';
   if(!title)return json({error:'INVALID_PRODUCT'},400);
   const key=str(request.headers.get('idempotency-key'),120);if(!key)return json({error:'IDEMPOTENCY_KEY_REQUIRED'},400);
   const old=await env.DB.prepare('SELECT operation,response_json FROM native_store_idempotency WHERE tenant_id=?1 AND key=?2').bind(tenant,key).first();
   if(old)return old.operation==='product.create'?new Response(old.response_json,{status:200,headers:HEADERS}):json({error:'IDEMPOTENCY_CONFLICT'},409);
   const productId=id('prd'),ts=now(),response={product:{id:productId,title,description,status:'draft',revision:1,created_at:ts,updated_at:ts}};
   await env.DB.batch([
    env.DB.prepare("INSERT INTO native_store_products(id,tenant_id,store_id,title,description,status,revision,created_at,updated_at) VALUES(?1,?2,?3,?4,?5,'draft',1,?6,?6)").bind(productId,tenant,storeId,title,description,ts),
    env.DB.prepare('INSERT INTO native_store_idempotency(tenant_id,key,operation,response_json,created_at) VALUES(?1,?2,?3,?4,?5)').bind(tenant,key,'product.create',JSON.stringify(response),ts),
    env.DB.prepare('INSERT INTO native_store_audit_events(id,tenant_id,store_id,actor_id,action,resource_type,resource_id,metadata_json,created_at) VALUES(?1,?2,?3,?4,?5,?6,?7,?8,?9)').bind(id('evt'),tenant,storeId,user.id,'product.created','product',productId,JSON.stringify({status:'draft'}),ts)
   ]);
   return json(response,201);
  }
  const productId=parts[5]||'';
  if(resource==='products'&&productId&&request.method==='PATCH'){
   const b=await readBody(request),title=str(b?.title,180),description=typeof b?.description==='string'?b.description.slice(0,5000):null,status=str(b?.status,20),revision=Number(b?.revision);
   if(!Number.isInteger(revision)||revision<1||(!title&&description===null&&!['draft','active','archived'].includes(status)))return json({error:'INVALID_PRODUCT_UPDATE'},400);
   const existing=await env.DB.prepare('SELECT id FROM native_store_products WHERE id=?1 AND tenant_id=?2 AND store_id=?3').bind(productId,tenant,storeId).first();if(!existing)return json({error:'NOT_FOUND'},404);
   const updated=await env.DB.prepare("UPDATE native_store_products SET title=COALESCE(?1,title),description=COALESCE(?2,description),status=COALESCE(?3,status),revision=revision+1,updated_at=?4 WHERE id=?5 AND tenant_id=?6 AND store_id=?7 AND revision=?8").bind(title,description,status,now(),productId,tenant,storeId,revision).run();
   if(!updated.meta?.changes)return json({error:'REVISION_CONFLICT'},409);
   await log(env.DB,tenant,storeId,user.id,'product.updated','product',productId,{revision:revision+1});
   const product=await env.DB.prepare('SELECT id,title,description,status,revision,created_at,updated_at FROM native_store_products WHERE id=?1 AND tenant_id=?2 AND store_id=?3').bind(productId,tenant,storeId).first();return json({product});
  }
  if(resource==='variants'&&request.method==='GET'){
   const productId=str(url.searchParams.get('product_id'),100);
   const result=await env.DB.prepare('SELECT id,product_id,sku,price_cents,currency,revision,created_at,updated_at FROM native_store_variants WHERE tenant_id=?1 AND store_id=?2 AND (?3 IS NULL OR product_id=?3) ORDER BY created_at DESC LIMIT 100').bind(tenant,storeId,productId).all();
   return json({variants:result.results||[]});
  }
  if(resource==='variants'&&request.method==='POST'){
   const b=await readBody(request),productId=str(b?.product_id,100),sku=str(b?.sku,80),price=Number(b?.price_cents),currency=str(b?.currency||'USD',3)?.toUpperCase();
   if(!productId||!sku||!Number.isSafeInteger(price)||price<0||!currency||! /^[A-Z]{3}$/.test(currency))return json({error:'INVALID_VARIANT'},400);
   const product=await env.DB.prepare('SELECT id FROM native_store_products WHERE id=?1 AND tenant_id=?2 AND store_id=?3').bind(productId,tenant,storeId).first();if(!product)return json({error:'NOT_FOUND'},404);
   const variantId=id('var'),ts=now();try{await env.DB.prepare('INSERT INTO native_store_variants(id,tenant_id,store_id,product_id,sku,price_cents,currency,revision,created_at,updated_at) VALUES(?1,?2,?3,?4,?5,?6,?7,1,?8,?8)').bind(variantId,tenant,storeId,productId,sku,price,currency,ts).run()}catch(e){if(String(e?.message||e).toLowerCase().includes('unique'))return json({error:'SKU_EXISTS'},409);throw e}
   await log(env.DB,tenant,storeId,user.id,'variant.created','variant',variantId,{productId});return json({variant:{id:variantId,product_id:productId,sku,price_cents:price,currency,revision:1}},201);
  }
  if(resource==='customers'&&request.method==='GET'){
   const {limit,offset}=page(url);const result=await env.DB.prepare('SELECT id,email,name,created_at,updated_at FROM native_store_customers WHERE tenant_id=?1 AND store_id=?2 ORDER BY created_at DESC LIMIT ?3 OFFSET ?4').bind(tenant,storeId,limit,offset).all();return json({customers:result.results||[],limit,offset});
  }
  if(resource==='customers'&&request.method==='POST'){
   const b=await readBody(request),email=str(b?.email,254)?.toLowerCase(),name=str(b?.name||'',160)||'';if(!email||! /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))return json({error:'INVALID_CUSTOMER'},400);
   const customerId=id('cus'),ts=now();try{await env.DB.prepare('INSERT INTO native_store_customers(id,tenant_id,store_id,email,name,created_at,updated_at) VALUES(?1,?2,?3,?4,?5,?6,?6)').bind(customerId,tenant,storeId,email,name,ts).run()}catch(e){if(String(e?.message||e).toLowerCase().includes('unique'))return json({error:'CUSTOMER_EXISTS'},409);throw e}
   await log(env.DB,tenant,storeId,user.id,'customer.created','customer',customerId);return json({customer:{id:customerId,email,name,created_at:ts,updated_at:ts}},201);
  }
  if(resource==='orders'&&request.method==='GET'){
   const {limit,offset}=page(url);const result=await env.DB.prepare('SELECT id,customer_id,status,payment_status,total_cents,currency,revision,created_at,updated_at FROM native_store_orders WHERE tenant_id=?1 AND store_id=?2 ORDER BY created_at DESC LIMIT ?3 OFFSET ?4').bind(tenant,storeId,limit,offset).all();return json({orders:result.results||[],limit,offset,paymentsEnabled:false});
  }
  if(resource==='orders'&&request.method==='POST'){
   const b=await readBody(request),total=Number(b?.total_cents),currency=str(b?.currency,3)?.toUpperCase();if(!Number.isSafeInteger(total)||total<0||!currency||! /^[A-Z]{3}$/.test(currency))return json({error:'INVALID_ORDER'},400);
   const orderId=id('ord'),ts=now();await env.DB.prepare("INSERT INTO native_store_orders(id,tenant_id,store_id,status,payment_status,total_cents,currency,created_at,updated_at) VALUES(?1,?2,?3,'pending','unpaid',?4,?5,?6,?6)").bind(orderId,tenant,storeId,total,currency,ts).run();
   await log(env.DB,tenant,storeId,user.id,'order.created','order',orderId,{paymentEnabled:false});return json({order:{id:orderId,status:'pending',payment_status:'unpaid',total_cents:total,currency,revision:1},paymentsEnabled:false},201);
  }
  if(resource==='locations'&&request.method==='GET'){
   const result=await env.DB.prepare('SELECT id,name,created_at FROM native_inventory_locations WHERE tenant_id=?1 AND store_id=?2 ORDER BY created_at ASC').bind(tenant,storeId).all();
   return json({locations:result.results||[]});
  }
  if(resource==='inventory'&&parts.length===5&&request.method==='GET'){
   const result=await env.DB.prepare('SELECT l.location_id,loc.name AS location_name,l.variant_id,v.sku,v.product_id,p.title AS product_title,l.quantity,l.revision,l.updated_at FROM native_inventory_levels l JOIN native_inventory_locations loc ON loc.id=l.location_id AND loc.tenant_id=l.tenant_id AND loc.store_id=l.store_id JOIN native_store_variants v ON v.id=l.variant_id AND v.tenant_id=l.tenant_id AND v.store_id=l.store_id JOIN native_store_products p ON p.id=v.product_id AND p.tenant_id=v.tenant_id AND p.store_id=v.store_id WHERE l.tenant_id=?1 AND l.store_id=?2 ORDER BY l.updated_at DESC LIMIT 100').bind(tenant,storeId).all();
   return json({levels:result.results||[]});
  }
  if(resource==='inventory'&&parts.length===5&&request.method==='POST'){
   const b=await readBody(request),variantId=str(b?.variant_id,100),locationId=str(b?.location_id,100),delta=Number(b?.delta),revision=Number(b?.revision),reason=str(b?.reason,240),key=str(request.headers.get('idempotency-key'),120);
   if(!variantId||!locationId||!Number.isInteger(delta)||delta===0||Math.abs(delta)>100000||!Number.isInteger(revision)||revision<1||!reason||!key)return json({error:'INVALID_INVENTORY_ADJUSTMENT'},400);
   const variant=await env.DB.prepare('SELECT id FROM native_store_variants WHERE id=?1 AND tenant_id=?2 AND store_id=?3').bind(variantId,tenant,storeId).first();
   const location=await env.DB.prepare('SELECT id FROM native_inventory_locations WHERE id=?1 AND tenant_id=?2 AND store_id=?3').bind(locationId,tenant,storeId).first();
   if(!variant||!location)return json({error:'NOT_FOUND'},404);
   const replay=await env.DB.prepare('SELECT variant_id,location_id,delta,quantity_after,reason FROM native_inventory_movements WHERE tenant_id=?1 AND idempotency_key=?2').bind(tenant,key).first();
   if(replay)return replay.variant_id===variantId&&replay.location_id===locationId&&replay.delta===delta&&replay.reason===reason?json({ok:true,replayed:true,quantity:replay.quantity_after}):json({error:'IDEMPOTENCY_CONFLICT'},409);
   const current=await env.DB.prepare('SELECT quantity,revision FROM native_inventory_levels WHERE tenant_id=?1 AND store_id=?2 AND location_id=?3 AND variant_id=?4').bind(tenant,storeId,locationId,variantId).first();
   if(!current)return json({error:'INVENTORY_LEVEL_NOT_INITIALIZED'},409);
   const after=current.quantity+delta;if(after<0)return json({error:'INSUFFICIENT_STOCK'},409);
   const ts=now(),movementId=id('mov');
   const results=await env.DB.batch([
    env.DB.prepare('UPDATE native_inventory_levels SET quantity=?1,revision=revision+1,updated_at=?2 WHERE tenant_id=?3 AND store_id=?4 AND location_id=?5 AND variant_id=?6 AND revision=?7 AND quantity=?8').bind(after,ts,tenant,storeId,locationId,variantId,revision,current.quantity),
    env.DB.prepare('INSERT INTO native_inventory_movements(id,tenant_id,store_id,location_id,variant_id,actor_id,delta,quantity_before,quantity_after,reason,idempotency_key,created_at) SELECT ?1,?2,?3,?4,?5,?6,?7,?8,?9,?10,?11,?12 WHERE changes()=1 AND EXISTS(SELECT 1 FROM native_inventory_levels WHERE tenant_id=?2 AND store_id=?3 AND location_id=?4 AND variant_id=?5 AND revision=?13 AND quantity=?9)').bind(movementId,tenant,storeId,locationId,variantId,user.id,delta,current.quantity,after,reason,key,ts,revision+1)
   ]);
   if(!results[0].meta?.changes)return json({error:'REVISION_CONFLICT'},409);
   await log(env.DB,tenant,storeId,user.id,'inventory.adjusted','inventory',variantId,{delta,quantityBefore:current.quantity,quantityAfter:after,reason,movementId});
   return json({ok:true,quantity:after,revision:revision+1,movementId});
  }
  if(resource==='inventory'&&parts[5]==='movements'&&request.method==='GET'){
   const {limit,offset}=page(url);
   const result=await env.DB.prepare('SELECT id,location_id,variant_id,delta,quantity_before,quantity_after,reason,actor_id,created_at FROM native_inventory_movements WHERE tenant_id=?1 AND store_id=?2 ORDER BY created_at DESC LIMIT ?3 OFFSET ?4').bind(tenant,storeId,limit,offset).all();
   return json({movements:result.results||[],limit,offset});
  }
  if(resource==='inventory'&&parts[5]==='levels'&&request.method==='POST'){
   const b=await readBody(request),variantId=str(b?.variant_id,100),locationId=str(b?.location_id,100),quantity=Number(b?.quantity),reason=str(b?.reason||'Initial stock',240),key=str(request.headers.get('idempotency-key'),120);
   if(!variantId||!locationId||!Number.isInteger(quantity)||quantity<0||quantity>100000||!reason||!key)return json({error:'INVALID_INITIAL_STOCK'},400);
   const variant=await env.DB.prepare('SELECT id FROM native_store_variants WHERE id=?1 AND tenant_id=?2 AND store_id=?3').bind(variantId,tenant,storeId).first();
   const location=await env.DB.prepare('SELECT id FROM native_inventory_locations WHERE id=?1 AND tenant_id=?2 AND store_id=?3').bind(locationId,tenant,storeId).first();
   if(!variant||!location)return json({error:'NOT_FOUND'},404);
   const replay=await env.DB.prepare('SELECT variant_id,location_id,delta,quantity_after,reason FROM native_inventory_movements WHERE tenant_id=?1 AND idempotency_key=?2').bind(tenant,key).first();
   if(replay)return replay.variant_id===variantId&&replay.location_id===locationId&&replay.delta===quantity&&replay.reason===reason?json({ok:true,replayed:true,quantity:replay.quantity_after}):json({error:'IDEMPOTENCY_CONFLICT'},409);
   const old=await env.DB.prepare('SELECT id,quantity FROM native_inventory_levels WHERE tenant_id=?1 AND store_id=?2 AND location_id=?3 AND variant_id=?4').bind(tenant,storeId,locationId,variantId).first();
   if(old)return json({error:'INVENTORY_LEVEL_EXISTS',quantity:old.quantity},409);
   const ts=now(),movementId=id('mov'),levelId=id('lvl');
   await env.DB.batch([
    env.DB.prepare('INSERT INTO native_inventory_levels(tenant_id,store_id,location_id,variant_id,quantity,revision,updated_at) VALUES(?1,?2,?3,?4,?5,1,?6)').bind(tenant,storeId,locationId,variantId,quantity,ts),
    env.DB.prepare('INSERT INTO native_inventory_movements(id,tenant_id,store_id,location_id,variant_id,actor_id,delta,quantity_before,quantity_after,reason,idempotency_key,created_at) VALUES(?1,?2,?3,?4,?5,?6,?7,0,?7,?8,?9,?10)').bind(movementId,tenant,storeId,locationId,variantId,user.id,quantity,quantity,reason,key,ts)
   ]);
   await log(env.DB,tenant,storeId,user.id,'inventory.initialized','inventory',variantId,{quantity,reason,movementId});
   return json({ok:true,quantity,revision:1,movementId},201);
  }
  if(resource==='fulfillments'&&request.method==='POST'){
   const b=await readBody(request),orderId=str(b?.order_id,100),status=str(b?.status,20),revision=Number(b?.revision),tracking=str(b?.tracking_ref||'',120);
   if(!orderId||!['pending','in_transit','delivered','cancelled'].includes(status)||!Number.isInteger(revision)||revision<1)return json({error:'INVALID_FULFILLMENT'},400);
   const order=await env.DB.prepare('SELECT id FROM native_store_orders WHERE id=?1 AND tenant_id=?2 AND store_id=?3').bind(orderId,tenant,storeId).first();if(!order)return json({error:'NOT_FOUND'},404);
   const fulfillmentId=id('ful');await env.DB.prepare('INSERT INTO native_fulfillments(id,tenant_id,store_id,order_id,status,tracking_ref,revision,created_at,updated_at) VALUES(?1,?2,?3,?4,?5,?6,?7,?8,?8)').bind(fulfillmentId,tenant,storeId,orderId,status,tracking,revision,now()).run();
   await log(env.DB,tenant,storeId,user.id,'fulfillment.created','fulfillment',fulfillmentId,{status});return json({fulfillment:{id:fulfillmentId,order_id:orderId,status,revision}},201);
  }
  if(resource==='locations'&&request.method==='POST'){
   const b=await readBody(request),name=str(b?.name,120);if(!name)return json({error:'INVALID_LOCATION'},400);
   const locationId=id('loc'),ts=now();await env.DB.prepare('INSERT INTO native_inventory_locations(id,tenant_id,store_id,name,created_at) VALUES(?1,?2,?3,?4,?5)').bind(locationId,tenant,storeId,name,ts).run();await log(env.DB,tenant,storeId,user.id,'inventory.location.created','location',locationId);return json({location:{id:locationId,name}},201);
  }
  return json({error:'NOT_FOUND'},404);
 }catch(error){return json({error:'NATIVE_COMMERCE_TEMPORARILY_UNAVAILABLE'},500)}
}
