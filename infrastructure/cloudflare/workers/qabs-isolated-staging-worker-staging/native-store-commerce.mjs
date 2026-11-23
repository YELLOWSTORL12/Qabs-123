import { currentUser } from './auth.mjs';
import { ensureSchema, tenantFor, audit } from './platform.mjs';

const TABLES = [
  "CREATE TABLE IF NOT EXISTS staging_stores (id TEXT PRIMARY KEY, tenant_id TEXT NOT NULL REFERENCES staging_tenants(id) ON DELETE CASCADE, name TEXT NOT NULL, slug TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'draft', created_at TEXT NOT NULL, UNIQUE (tenant_id, slug))",
  "CREATE TABLE IF NOT EXISTS native_store_products (id TEXT PRIMARY KEY, tenant_id TEXT NOT NULL REFERENCES staging_tenants(id) ON DELETE CASCADE, store_id TEXT NOT NULL REFERENCES staging_stores(id) ON DELETE CASCADE, title TEXT NOT NULL, description TEXT NOT NULL DEFAULT '', status TEXT NOT NULL DEFAULT 'draft' CHECK(status IN ('draft','active','archived')), revision INTEGER NOT NULL DEFAULT 1, created_at TEXT NOT NULL, updated_at TEXT NOT NULL)",
  "CREATE INDEX IF NOT EXISTS idx_native_products_store ON native_store_products(tenant_id,store_id,updated_at DESC)",
  "CREATE TABLE IF NOT EXISTS native_store_variants (id TEXT PRIMARY KEY, tenant_id TEXT NOT NULL REFERENCES staging_tenants(id) ON DELETE CASCADE, store_id TEXT NOT NULL REFERENCES staging_stores(id) ON DELETE CASCADE, product_id TEXT NOT NULL REFERENCES native_store_products(id) ON DELETE CASCADE, sku TEXT NOT NULL, price_cents INTEGER NOT NULL CHECK(price_cents>=0), currency TEXT NOT NULL CHECK(length(currency)=3), revision INTEGER NOT NULL DEFAULT 1, created_at TEXT NOT NULL, updated_at TEXT NOT NULL, UNIQUE(store_id,sku))",
  "CREATE INDEX IF NOT EXISTS idx_native_variants_product ON native_store_variants(tenant_id,store_id,product_id)",
  "CREATE TABLE IF NOT EXISTS native_store_media (id TEXT PRIMARY KEY, tenant_id TEXT NOT NULL REFERENCES staging_tenants(id) ON DELETE CASCADE, store_id TEXT NOT NULL REFERENCES staging_stores(id) ON DELETE CASCADE, product_id TEXT NOT NULL REFERENCES native_store_products(id) ON DELETE CASCADE, object_key TEXT NOT NULL, alt_text TEXT NOT NULL DEFAULT '', created_at TEXT NOT NULL)",
  "CREATE TABLE IF NOT EXISTS native_inventory_locations (id TEXT PRIMARY KEY, tenant_id TEXT NOT NULL REFERENCES staging_tenants(id) ON DELETE CASCADE, store_id TEXT NOT NULL REFERENCES staging_stores(id) ON DELETE CASCADE, name TEXT NOT NULL, created_at TEXT NOT NULL, UNIQUE(store_id,name))",
  "CREATE TABLE IF NOT EXISTS native_inventory_levels (tenant_id TEXT NOT NULL REFERENCES staging_tenants(id) ON DELETE CASCADE, store_id TEXT NOT NULL REFERENCES staging_stores(id) ON DELETE CASCADE, location_id TEXT NOT NULL REFERENCES native_inventory_locations(id) ON DELETE CASCADE, variant_id TEXT NOT NULL REFERENCES native_store_variants(id) ON DELETE CASCADE, quantity INTEGER NOT NULL DEFAULT 0 CHECK(quantity>=0), revision INTEGER NOT NULL DEFAULT 1, updated_at TEXT NOT NULL, PRIMARY KEY(location_id,variant_id))",
  "CREATE TABLE IF NOT EXISTS native_store_customers (id TEXT PRIMARY KEY, tenant_id TEXT NOT NULL REFERENCES staging_tenants(id) ON DELETE CASCADE, store_id TEXT NOT NULL REFERENCES staging_stores(id) ON DELETE CASCADE, email TEXT NOT NULL, name TEXT NOT NULL DEFAULT '', created_at TEXT NOT NULL, updated_at TEXT NOT NULL, UNIQUE(store_id,email))",
  "CREATE INDEX IF NOT EXISTS idx_native_customers_store ON native_store_customers(tenant_id,store_id,created_at DESC)",
  "CREATE TABLE IF NOT EXISTS native_store_orders (id TEXT PRIMARY KEY, tenant_id TEXT NOT NULL REFERENCES staging_tenants(id) ON DELETE CASCADE, store_id TEXT NOT NULL REFERENCES staging_stores(id) ON DELETE CASCADE, customer_id TEXT REFERENCES native_store_customers(id) ON DELETE SET NULL, status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','processing','fulfilled','cancelled')), payment_status TEXT NOT NULL DEFAULT 'unpaid' CHECK(payment_status IN ('unpaid','not_applicable')), total_cents INTEGER NOT NULL CHECK(total_cents>=0), currency TEXT NOT NULL CHECK(length(currency)=3), revision INTEGER NOT NULL DEFAULT 1, created_at TEXT NOT NULL, updated_at TEXT NOT NULL)",
  "CREATE INDEX IF NOT EXISTS idx_native_orders_store ON native_store_orders(tenant_id,store_id,created_at DESC)",
  "CREATE TABLE IF NOT EXISTS native_store_order_items (id TEXT PRIMARY KEY, tenant_id TEXT NOT NULL REFERENCES staging_tenants(id) ON DELETE CASCADE, store_id TEXT NOT NULL REFERENCES staging_stores(id) ON DELETE CASCADE, order_id TEXT NOT NULL REFERENCES native_store_orders(id) ON DELETE CASCADE, variant_id TEXT REFERENCES native_store_variants(id) ON DELETE SET NULL, title_snapshot TEXT NOT NULL, quantity INTEGER NOT NULL CHECK(quantity>0), unit_price_cents INTEGER NOT NULL CHECK(unit_price_cents>=0))",
  "CREATE TABLE IF NOT EXISTS native_internal_test_orders (order_id TEXT PRIMARY KEY REFERENCES native_store_orders(id) ON DELETE CASCADE, tenant_id TEXT NOT NULL REFERENCES staging_tenants(id) ON DELETE CASCADE, store_id TEXT NOT NULL REFERENCES staging_stores(id) ON DELETE CASCADE, verified INTEGER NOT NULL CHECK(verified=1), created_at TEXT NOT NULL)",
  "CREATE TABLE IF NOT EXISTS native_fulfillments (id TEXT PRIMARY KEY, tenant_id TEXT NOT NULL REFERENCES staging_tenants(id) ON DELETE CASCADE, store_id TEXT NOT NULL REFERENCES staging_stores(id) ON DELETE CASCADE, order_id TEXT NOT NULL REFERENCES native_store_orders(id) ON DELETE CASCADE, status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','in_transit','delivered','cancelled')), tracking_ref TEXT, revision INTEGER NOT NULL DEFAULT 1, created_at TEXT NOT NULL, updated_at TEXT NOT NULL)",
  "CREATE TABLE IF NOT EXISTS native_store_audit_events (id TEXT PRIMARY KEY, tenant_id TEXT NOT NULL REFERENCES staging_tenants(id) ON DELETE CASCADE, store_id TEXT NOT NULL REFERENCES staging_stores(id) ON DELETE CASCADE, actor_id TEXT NOT NULL REFERENCES staging_users(id) ON DELETE RESTRICT, action TEXT NOT NULL, resource_type TEXT NOT NULL, resource_id TEXT, metadata_json TEXT NOT NULL, created_at TEXT NOT NULL)",
  "CREATE INDEX IF NOT EXISTS idx_native_audit_store ON native_store_audit_events(tenant_id,store_id,created_at DESC)",
  "CREATE TABLE IF NOT EXISTS native_store_attempts (tenant_id TEXT NOT NULL REFERENCES staging_tenants(id) ON DELETE CASCADE, attempt_key TEXT NOT NULL, store_id TEXT NOT NULL REFERENCES staging_stores(id) ON DELETE CASCADE, actor_id TEXT NOT NULL REFERENCES staging_users(id) ON DELETE RESTRICT, payload_hash TEXT NOT NULL, response_json TEXT NOT NULL, created_at TEXT NOT NULL, PRIMARY KEY(tenant_id,attempt_key))",
  "CREATE TABLE IF NOT EXISTS native_variant_attempts (tenant_id TEXT NOT NULL REFERENCES staging_tenants(id) ON DELETE CASCADE, attempt_key TEXT NOT NULL, store_id TEXT NOT NULL REFERENCES staging_stores(id) ON DELETE CASCADE, actor_id TEXT NOT NULL REFERENCES staging_users(id) ON DELETE RESTRICT, payload_hash TEXT NOT NULL, response_json TEXT NOT NULL, created_at TEXT NOT NULL, PRIMARY KEY(tenant_id,attempt_key))",
  "CREATE TABLE IF NOT EXISTS native_product_attempts (tenant_id TEXT NOT NULL REFERENCES staging_tenants(id) ON DELETE CASCADE, attempt_key TEXT NOT NULL, store_id TEXT NOT NULL REFERENCES staging_stores(id) ON DELETE CASCADE, actor_id TEXT NOT NULL REFERENCES staging_users(id) ON DELETE RESTRICT, payload_hash TEXT NOT NULL, response_json TEXT NOT NULL, created_at TEXT NOT NULL, PRIMARY KEY(tenant_id,attempt_key))",
  "CREATE TABLE IF NOT EXISTS native_order_attempts (tenant_id TEXT NOT NULL REFERENCES staging_tenants(id) ON DELETE CASCADE, attempt_key TEXT NOT NULL, store_id TEXT NOT NULL REFERENCES staging_stores(id) ON DELETE CASCADE, actor_id TEXT NOT NULL REFERENCES staging_users(id) ON DELETE RESTRICT, payload_hash TEXT NOT NULL, response_json TEXT NOT NULL, created_at TEXT NOT NULL, PRIMARY KEY(tenant_id,attempt_key))",
  "CREATE TABLE IF NOT EXISTS native_store_idempotency (tenant_id TEXT NOT NULL REFERENCES staging_tenants(id) ON DELETE CASCADE, key TEXT NOT NULL, operation TEXT NOT NULL, response_json TEXT NOT NULL, created_at TEXT NOT NULL, PRIMARY KEY(tenant_id,key))"
];
const HEADERS={'content-type':'application/json; charset=utf-8','cache-control':'no-store'};
const WRITE_ROLES=new Set(['owner','admin','operations']);
const json=(data,status=200)=>new Response(JSON.stringify(data),{status,headers:HEADERS});
const id=(p)=>p+'_'+crypto.randomUUID().replaceAll('-','');
const now=()=>new Date().toISOString();
const str=(v,n)=>typeof v==='string'&&v.trim()&&v.trim().length<=n?v.trim():null;
async function readBody(req){try{const v=await req.json();return v&&typeof v==='object'&&!Array.isArray(v)?v:null}catch{return null}}
async function productPayloadHash(storeId, actorId, title, description){
 const bytes=new TextEncoder().encode(JSON.stringify([storeId,actorId,title,description]));
 const digest=await crypto.subtle.digest('SHA-256',bytes);
 return Array.from(new Uint8Array(digest),b=>b.toString(16).padStart(2,'0')).join('');
}
async function orderPayloadHash(storeId,actorId,total,currency){
 const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify([storeId,actorId,total,currency])));
 return Array.from(new Uint8Array(digest),v=>v.toString(16).padStart(2,'0')).join('');
}
async function testOrderPayloadHash(storeId,actorId,items){
 const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify(['internal-test-v1',storeId,actorId,items])));
 return Array.from(new Uint8Array(digest),v=>v.toString(16).padStart(2,'0')).join('');
}
async function attemptHash(values){
 const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify(values)));
 return Array.from(new Uint8Array(digest),v=>v.toString(16).padStart(2,'0')).join('');
}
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
  if(parts[2]==='stores'&&parts.length===3&&request.method==='POST'){
   if(!WRITE_ROLES.has(member.role))return json({error:'FORBIDDEN'},403);
   const b=await readBody(request),key=str(request.headers.get('idempotency-key'),120),name=str(b?.name,160),slug=str(b?.slug,80)?.toLowerCase();
   if(!b||Object.keys(b).some(k=>!['name','slug'].includes(k))||!name||!slug||! /^[a-z0-9][a-z0-9-]{1,78}[a-z0-9]$/.test(slug))return json({error:'INVALID_STORE'},400);
   if(!key)return json({error:'IDEMPOTENCY_KEY_REQUIRED'},400);
   const payloadHash=await attemptHash(['test-store-v1',user.id,name,slug]);
   const getAttempt=()=>env.DB.prepare('SELECT actor_id,payload_hash,response_json FROM native_store_attempts WHERE tenant_id=?1 AND attempt_key=?2').bind(tenant,key).first();
   const replay=old=>old.actor_id===user.id&&old.payload_hash===payloadHash?new Response(old.response_json,{status:200,headers:HEADERS}):json({error:'IDEMPOTENCY_CONFLICT'},409);
   const old=await getAttempt();if(old)return replay(old);
   const sid=id('store'),stamp=now(),response={store:{id:sid,name,slug,status:'draft',created_at:stamp},publicationEnabled:false,paymentsEnabled:false};
   try{await env.DB.batch([
    env.DB.prepare("INSERT INTO staging_stores(id,tenant_id,name,slug,status,created_at) VALUES(?1,?2,?3,?4,'draft',?5)").bind(sid,tenant,name,slug,stamp),
    env.DB.prepare('INSERT INTO native_store_attempts(tenant_id,attempt_key,store_id,actor_id,payload_hash,response_json,created_at) VALUES(?1,?2,?3,?4,?5,?6,?7)').bind(tenant,key,sid,user.id,payloadHash,JSON.stringify(response),stamp),
    env.DB.prepare('INSERT INTO native_store_audit_events(id,tenant_id,store_id,actor_id,action,resource_type,resource_id,metadata_json,created_at) VALUES(?1,?2,?3,?4,?5,?6,?7,?8,?9)').bind(id('evt'),tenant,sid,user.id,'store.created','store',sid,JSON.stringify({status:'draft'}),stamp)
   ])}catch(error){const winner=await getAttempt();if(winner)return replay(winner);if(String(error?.message||error).toLowerCase().includes('unique'))return json({error:'STORE_SLUG_EXISTS'},409);throw error}
   return json(response,201);
  }
  if(parts[2]!=='stores'||!storeId)return json({error:'NOT_FOUND'},404);
  if(!await store(env.DB,tenant,storeId))return json({error:'NOT_FOUND'},404);
  if(mutation&&!WRITE_ROLES.has(member.role))return json({error:'FORBIDDEN'},403);
  const resource=parts[4]||'';
  if(resource==='products'&&parts.length===5&&request.method==='GET'){
   const {limit,offset}=page(url);const q=str(url.searchParams.get('q'),100);
   const result=await env.DB.prepare("SELECT id,title,description,status,revision,created_at,updated_at FROM native_store_products WHERE tenant_id=?1 AND store_id=?2 AND (?3 IS NULL OR title LIKE '%'||?3||'%') ORDER BY updated_at DESC LIMIT ?4 OFFSET ?5").bind(tenant,storeId,q,limit,offset).all();
   return json({products:result.results||[],limit,offset});
  }
  if(resource==='products'&&parts.length===5&&request.method==='POST'){
   const b=await readBody(request),title=str(b?.title,180),description=typeof b?.description==='string'?b.description.slice(0,5000):'';
   if(!title)return json({error:'INVALID_PRODUCT'},400);
   const key=str(request.headers.get('idempotency-key'),120);if(!key)return json({error:'IDEMPOTENCY_KEY_REQUIRED'},400);
   const payloadHash=await productPayloadHash(storeId,user.id,title,description);
   const getAttempt=()=>env.DB.prepare('SELECT store_id,actor_id,payload_hash,response_json FROM native_product_attempts WHERE tenant_id=?1 AND attempt_key=?2').bind(tenant,key).first();
   const replay=old=>old.store_id===storeId&&old.actor_id===user.id&&old.payload_hash===payloadHash
    ?new Response(old.response_json,{status:200,headers:HEADERS}):json({error:'IDEMPOTENCY_CONFLICT'},409);
   const old=await getAttempt();if(old)return replay(old);
   // Legacy records lack a payload fingerprint and store binding. Fail closed;
   // never replay their response across stores or silently create a duplicate.
   const legacy=await env.DB.prepare('SELECT operation FROM native_store_idempotency WHERE tenant_id=?1 AND key=?2').bind(tenant,key).first();
   if(legacy)return json({error:'IDEMPOTENCY_LEGACY_KEY'},409);
   const productId=id('prd'),ts=now(),response={product:{id:productId,title,description,status:'draft',revision:1,created_at:ts,updated_at:ts}};
   try{
    await env.DB.batch([
     env.DB.prepare("INSERT INTO native_store_products(id,tenant_id,store_id,title,description,status,revision,created_at,updated_at) VALUES(?1,?2,?3,?4,?5,'draft',1,?6,?6)").bind(productId,tenant,storeId,title,description,ts),
     env.DB.prepare('INSERT INTO native_product_attempts(tenant_id,attempt_key,store_id,actor_id,payload_hash,response_json,created_at) VALUES(?1,?2,?3,?4,?5,?6,?7)').bind(tenant,key,storeId,user.id,payloadHash,JSON.stringify(response),ts),
     env.DB.prepare('INSERT INTO native_store_audit_events(id,tenant_id,store_id,actor_id,action,resource_type,resource_id,metadata_json,created_at) VALUES(?1,?2,?3,?4,?5,?6,?7,?8,?9)').bind(id('evt'),tenant,storeId,user.id,'product.created','product',productId,JSON.stringify({status:'draft'}),ts)
    ]);
   }catch(error){
    // A competing transaction may have committed this key after the first read.
    // Re-read only after batch failure; without a committed attempt, fail closed.
    const winner=await getAttempt();if(winner)return replay(winner);throw error;
   }
   return json(response,201);
  }
  const productId=parts[5]||'';
  if(resource==='products'&&productId&&parts.length===6&&request.method==='GET'){
   const product=await env.DB.prepare('SELECT id,title,description,status,revision,created_at,updated_at FROM native_store_products WHERE id=?1 AND tenant_id=?2 AND store_id=?3').bind(productId,tenant,storeId).first();
   if(!product)return json({error:'NOT_FOUND'},404);
   const variants=await env.DB.prepare('SELECT id,product_id,sku,price_cents,currency,revision,created_at,updated_at FROM native_store_variants WHERE tenant_id=?1 AND store_id=?2 AND product_id=?3 ORDER BY created_at DESC LIMIT 100').bind(tenant,storeId,productId).all();
   return json({product,variants:variants.results||[]});
  }
  if(resource==='products'&&productId&&parts.length===6&&request.method==='PATCH'){
   const b=await readBody(request);
   if(!b||Object.keys(b).some(k=>!['title','description','status','revision'].includes(k))||!Number.isSafeInteger(b.revision)||b.revision<1||!['title','description','status'].some(k=>Object.hasOwn(b,k)))return json({error:'INVALID_PRODUCT_UPDATE'},400);
   if(Object.hasOwn(b,'title')&&!str(b.title,180)||Object.hasOwn(b,'description')&&(typeof b.description!=='string'||b.description.length>5000)||Object.hasOwn(b,'status')&&!['draft','active','archived'].includes(b.status))return json({error:'INVALID_PRODUCT_UPDATE'},400);
   const title=Object.hasOwn(b,'title')?str(b.title,180):null,description=Object.hasOwn(b,'description')?b.description:null,status=Object.hasOwn(b,'status')?b.status:null,revision=b.revision;
   const existing=await env.DB.prepare('SELECT id FROM native_store_products WHERE id=?1 AND tenant_id=?2 AND store_id=?3').bind(productId,tenant,storeId).first();if(!existing)return json({error:'NOT_FOUND'},404);
   const stamp=now();
   // D1 batch executes atomically. The audit insert is conditional on this exact
   // revisioned update, so a failed audit cannot leave an unrecorded change.
   const result=await env.DB.batch([
    env.DB.prepare("UPDATE native_store_products SET title=COALESCE(?1,title),description=COALESCE(?2,description),status=COALESCE(?3,status),revision=revision+1,updated_at=?4 WHERE id=?5 AND tenant_id=?6 AND store_id=?7 AND revision=?8").bind(title,description,status,stamp,productId,tenant,storeId,revision),
    env.DB.prepare('INSERT INTO native_store_audit_events(id,tenant_id,store_id,actor_id,action,resource_type,resource_id,metadata_json,created_at) SELECT ?1,?2,?3,?4,?5,?6,?7,?8,?9 WHERE changes()=1').bind(id('evt'),tenant,storeId,user.id,'product.updated','product',productId,JSON.stringify({revision:revision+1}),stamp)
   ]);
   if(!result[0]?.meta?.changes)return json({error:'REVISION_CONFLICT'},409);
   const product=await env.DB.prepare('SELECT id,title,description,status,revision,created_at,updated_at FROM native_store_products WHERE id=?1 AND tenant_id=?2 AND store_id=?3').bind(productId,tenant,storeId).first();return json({product});
  }
  if(resource==='variants'&&parts.length===5&&request.method==='GET'){
   const productId=str(url.searchParams.get('product_id'),100);
   const result=await env.DB.prepare('SELECT id,product_id,sku,price_cents,currency,revision,created_at,updated_at FROM native_store_variants WHERE tenant_id=?1 AND store_id=?2 AND (?3 IS NULL OR product_id=?3) ORDER BY created_at DESC LIMIT 100').bind(tenant,storeId,productId).all();
   return json({variants:result.results||[]});
  }
  if(resource==='variants'&&parts.length===5&&request.method==='POST'){
   const b=await readBody(request),productId=str(b?.product_id,100),sku=str(b?.sku,80),currency=typeof b?.currency==='string'?b.currency.toUpperCase():null,key=str(request.headers.get('idempotency-key'),120);
   if(!b||Object.keys(b).some(k=>!['product_id','sku','price_cents','currency'].includes(k))||!productId||!sku||!Number.isSafeInteger(b.price_cents)||b.price_cents<0||!currency||! /^[A-Z]{3}$/.test(currency))return json({error:'INVALID_VARIANT'},400);
   if(!key)return json({error:'IDEMPOTENCY_KEY_REQUIRED'},400);
   const price=b.price_cents,payloadHash=await attemptHash(['variant-v1',storeId,user.id,productId,sku,price,currency]);
   const getAttempt=()=>env.DB.prepare('SELECT store_id,actor_id,payload_hash,response_json FROM native_variant_attempts WHERE tenant_id=?1 AND attempt_key=?2').bind(tenant,key).first();
   const replay=old=>old.store_id===storeId&&old.actor_id===user.id&&old.payload_hash===payloadHash?new Response(old.response_json,{status:200,headers:HEADERS}):json({error:'IDEMPOTENCY_CONFLICT'},409);
   const old=await getAttempt();if(old)return replay(old);
   const product=await env.DB.prepare('SELECT id FROM native_store_products WHERE id=?1 AND tenant_id=?2 AND store_id=?3').bind(productId,tenant,storeId).first();if(!product)return json({error:'NOT_FOUND'},404);
   const variantId=id('var'),stamp=now(),response={variant:{id:variantId,product_id:productId,sku,price_cents:price,currency,revision:1}};
   try{await env.DB.batch([
    env.DB.prepare('INSERT INTO native_store_variants(id,tenant_id,store_id,product_id,sku,price_cents,currency,revision,created_at,updated_at) VALUES(?1,?2,?3,?4,?5,?6,?7,1,?8,?8)').bind(variantId,tenant,storeId,productId,sku,price,currency,stamp),
    env.DB.prepare('INSERT INTO native_variant_attempts(tenant_id,attempt_key,store_id,actor_id,payload_hash,response_json,created_at) VALUES(?1,?2,?3,?4,?5,?6,?7)').bind(tenant,key,storeId,user.id,payloadHash,JSON.stringify(response),stamp),
    env.DB.prepare('INSERT INTO native_store_audit_events(id,tenant_id,store_id,actor_id,action,resource_type,resource_id,metadata_json,created_at) VALUES(?1,?2,?3,?4,?5,?6,?7,?8,?9)').bind(id('evt'),tenant,storeId,user.id,'variant.created','variant',variantId,JSON.stringify({productId}),stamp)
   ])}catch(error){const winner=await getAttempt();if(winner)return replay(winner);if(String(error?.message||error).toLowerCase().includes('unique'))return json({error:'SKU_EXISTS'},409);throw error}
   return json(response,201);
  }
  if(resource==='variants'&&parts[5]&&parts.length===6&&request.method==='PATCH'){
   const variantId=parts[5],b=await readBody(request);
   if(!b||Object.keys(b).some(k=>!['revision','sku','price_cents','currency'].includes(k))||!Number.isSafeInteger(b.revision)||b.revision<1||!['sku','price_cents','currency'].some(k=>Object.hasOwn(b,k)))return json({error:'INVALID_VARIANT_UPDATE'},400);
   if(Object.hasOwn(b,'sku')&&!str(b.sku,80)||Object.hasOwn(b,'price_cents')&&(!Number.isSafeInteger(b.price_cents)||b.price_cents<0)||Object.hasOwn(b,'currency')&&(typeof b.currency!=='string'||! /^[A-Za-z]{3}$/.test(b.currency)))return json({error:'INVALID_VARIANT_UPDATE'},400);
   const existing=await env.DB.prepare('SELECT id FROM native_store_variants WHERE id=?1 AND tenant_id=?2 AND store_id=?3').bind(variantId,tenant,storeId).first();if(!existing)return json({error:'NOT_FOUND'},404);
   const sku=Object.hasOwn(b,'sku')?str(b.sku,80):null,price=Object.hasOwn(b,'price_cents')?b.price_cents:null,currency=Object.hasOwn(b,'currency')?b.currency.toUpperCase():null,stamp=now();let result;
   try{
    result=await env.DB.batch([
     env.DB.prepare('UPDATE native_store_variants SET sku=COALESCE(?1,sku),price_cents=COALESCE(?2,price_cents),currency=COALESCE(?3,currency),revision=revision+1,updated_at=?4 WHERE id=?5 AND tenant_id=?6 AND store_id=?7 AND revision=?8').bind(sku,price,currency,stamp,variantId,tenant,storeId,b.revision),
     env.DB.prepare('INSERT INTO native_store_audit_events(id,tenant_id,store_id,actor_id,action,resource_type,resource_id,metadata_json,created_at) SELECT ?1,?2,?3,?4,?5,?6,?7,?8,?9 WHERE changes()=1').bind(id('evt'),tenant,storeId,user.id,'variant.updated','variant',variantId,JSON.stringify({revision:b.revision+1}),stamp)
    ]);
   }catch(error){if(String(error?.message||error).toLowerCase().includes('unique'))return json({error:'SKU_EXISTS'},409);throw error}
   if(!result[0]?.meta?.changes)return json({error:'REVISION_CONFLICT'},409);
   const variant=await env.DB.prepare('SELECT id,product_id,sku,price_cents,currency,revision,created_at,updated_at FROM native_store_variants WHERE id=?1 AND tenant_id=?2 AND store_id=?3').bind(variantId,tenant,storeId).first();return json({variant});
  }
  if(resource==='customers'&&request.method==='GET'){
   const {limit,offset}=page(url);const result=await env.DB.prepare('SELECT id,email,name,created_at,updated_at FROM native_store_customers WHERE tenant_id=?1 AND store_id=?2 ORDER BY created_at DESC LIMIT ?3 OFFSET ?4').bind(tenant,storeId,limit,offset).all();return json({customers:result.results||[],limit,offset});
  }
  if(resource==='customers'&&request.method==='POST'){
   const b=await readBody(request),email=str(b?.email,254)?.toLowerCase(),name=str(b?.name||'',160)||'';if(!email||! /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))return json({error:'INVALID_CUSTOMER'},400);
   const customerId=id('cus'),ts=now();try{await env.DB.prepare('INSERT INTO native_store_customers(id,tenant_id,store_id,email,name,created_at,updated_at) VALUES(?1,?2,?3,?4,?5,?6,?6)').bind(customerId,tenant,storeId,email,name,ts).run()}catch(e){if(String(e?.message||e).toLowerCase().includes('unique'))return json({error:'CUSTOMER_EXISTS'},409);throw e}
   await log(env.DB,tenant,storeId,user.id,'customer.created','customer',customerId);return json({customer:{id:customerId,email,name,created_at:ts,updated_at:ts}},201);
  }
  if(resource==='test-orders'&&parts.length===5&&request.method==='POST'){
   const b=await readBody(request),key=str(request.headers.get('idempotency-key'),120);
   if(!b||Object.keys(b).some(k=>!['items','confirm'].includes(k))||b.confirm!==true||!Array.isArray(b.items)||b.items.length<1||b.items.length>20)return json({error:'INVALID_TEST_ORDER'},400);
   if(!key)return json({error:'IDEMPOTENCY_KEY_REQUIRED'},400);
   if(b.items.some(x=>!x||typeof x!=='object'||Array.isArray(x)||Object.keys(x).some(k=>!['variant_id','quantity'].includes(k))||!str(x.variant_id,100)||!Number.isSafeInteger(x.quantity)||x.quantity<1||x.quantity>100))return json({error:'INVALID_TEST_ORDER'},400);
   const items=b.items.map(x=>({variant_id:str(x.variant_id,100),quantity:x.quantity})).sort((a,b)=>a.variant_id.localeCompare(b.variant_id));
   if(new Set(items.map(x=>x.variant_id)).size!==items.length)return json({error:'DUPLICATE_VARIANT'},400);
   const payloadHash=await testOrderPayloadHash(storeId,user.id,items);
   const getAttempt=()=>env.DB.prepare('SELECT store_id,actor_id,payload_hash,response_json FROM native_order_attempts WHERE tenant_id=?1 AND attempt_key=?2').bind(tenant,key).first();
   const replay=old=>old.store_id===storeId&&old.actor_id===user.id&&old.payload_hash===payloadHash?new Response(old.response_json,{status:200,headers:HEADERS}):json({error:'IDEMPOTENCY_CONFLICT'},409);
   const old=await getAttempt();if(old)return replay(old);
   if(await env.DB.prepare('SELECT operation FROM native_store_idempotency WHERE tenant_id=?1 AND key=?2').bind(tenant,key).first())return json({error:'IDEMPOTENCY_LEGACY_KEY'},409);
   const selected=[];let total=0,currency=null;
   for(const item of items){
    const v=await env.DB.prepare("SELECT v.id,v.price_cents,v.currency,v.revision variant_revision,p.title,p.revision product_revision FROM native_store_variants v JOIN native_store_products p ON p.id=v.product_id AND p.tenant_id=v.tenant_id AND p.store_id=v.store_id WHERE v.id=?1 AND v.tenant_id=?2 AND v.store_id=?3 AND p.status!='archived'").bind(item.variant_id,tenant,storeId).first();
    if(!v)return json({error:'VARIANT_NOT_FOUND'},404);
    if(!Number.isSafeInteger(v.price_cents)||v.price_cents<0||currency&&currency!==v.currency)return json({error:'INVALID_TEST_ORDER_CURRENCY'},400);
    currency=v.currency;total+=v.price_cents*item.quantity;if(!Number.isSafeInteger(total)||total>100000000)return json({error:'TEST_ORDER_TOTAL_LIMIT'},400);
    selected.push({...v,quantity:item.quantity});
   }
   const orderId=id('ord'),stamp=now(),response={order:{id:orderId,status:'pending',payment_status:'unpaid',total_cents:total,currency,revision:1,order_kind:'internal_test'},items:selected.map(v=>({variant_id:v.id,title_snapshot:v.title,quantity:v.quantity,unit_price_cents:v.price_cents})),paymentsEnabled:false,stockReserved:false,shipmentActionPerformed:false,notificationsSent:false};
   const statements=[env.DB.prepare("INSERT INTO native_store_orders(id,tenant_id,store_id,status,payment_status,total_cents,currency,created_at,updated_at) VALUES(?1,?2,?3,'pending','unpaid',?4,?5,?6,?6)").bind(orderId,tenant,storeId,total,currency,stamp)];
   for(const v of selected)statements.push(env.DB.prepare("INSERT INTO native_store_order_items(id,tenant_id,store_id,order_id,variant_id,title_snapshot,quantity,unit_price_cents) SELECT ?1,?2,?3,?4,v.id,p.title,?5,v.price_cents FROM native_store_variants v JOIN native_store_products p ON p.id=v.product_id AND p.tenant_id=v.tenant_id AND p.store_id=v.store_id WHERE v.id=?6 AND v.tenant_id=?2 AND v.store_id=?3 AND v.revision=?7 AND p.revision=?8 AND v.price_cents=?9 AND v.currency=?10 AND p.title=?11 AND p.status!='archived'").bind(id('item'),tenant,storeId,orderId,v.quantity,v.id,v.variant_revision,v.product_revision,v.price_cents,v.currency,v.title));
   // CHECK(verified=1) aborts the entire D1 batch if any snapshot changed
   // or an item is missing, preventing a partial or stale-priced test order.
   statements.push(env.DB.prepare('INSERT INTO native_internal_test_orders(order_id,tenant_id,store_id,verified,created_at) SELECT ?1,?2,?3,CASE WHEN COUNT(*)=?4 AND COALESCE(SUM(quantity*unit_price_cents),0)=?5 THEN 1 ELSE 0 END,?6 FROM native_store_order_items WHERE tenant_id=?2 AND store_id=?3 AND order_id=?1').bind(orderId,tenant,storeId,selected.length,total,stamp));
   statements.push(env.DB.prepare('INSERT INTO native_order_attempts(tenant_id,attempt_key,store_id,actor_id,payload_hash,response_json,created_at) VALUES(?1,?2,?3,?4,?5,?6,?7)').bind(tenant,key,storeId,user.id,payloadHash,JSON.stringify(response),stamp));
   statements.push(env.DB.prepare('INSERT INTO native_store_audit_events(id,tenant_id,store_id,actor_id,action,resource_type,resource_id,metadata_json,created_at) VALUES(?1,?2,?3,?4,?5,?6,?7,?8,?9)').bind(id('evt'),tenant,storeId,user.id,'order.test.created','order',orderId,JSON.stringify({itemCount:selected.length,paymentEnabled:false}),stamp));
   try{await env.DB.batch(statements)}catch(error){const winner=await getAttempt();if(winner)return replay(winner);if(String(error?.message||error).includes('CHECK constraint failed'))return json({error:'TEST_ORDER_SNAPSHOT_CHANGED'},409);throw error}
   return json(response,201);
  }
  if(resource==='orders'&&parts.length===5&&request.method==='GET'){
   const {limit,offset}=page(url);const result=await env.DB.prepare("SELECT o.id,o.customer_id,o.status,o.payment_status,o.total_cents,o.currency,o.revision,o.created_at,o.updated_at,CASE WHEN EXISTS(SELECT 1 FROM native_internal_test_orders t WHERE t.order_id=o.id AND t.tenant_id=o.tenant_id AND t.store_id=o.store_id) THEN 'internal_test' ELSE 'unclassified' END order_kind FROM native_store_orders o WHERE o.tenant_id=?1 AND o.store_id=?2 ORDER BY o.created_at DESC LIMIT ?3 OFFSET ?4").bind(tenant,storeId,limit,offset).all();return json({orders:result.results||[],limit,offset,paymentsEnabled:false});
  }
  if(resource==='orders'&&parts.length===5&&request.method==='POST'){
   const b=await readBody(request);if(!b||Object.keys(b).some(k=>!['total_cents','currency'].includes(k))||!Number.isSafeInteger(b.total_cents)||b.total_cents<0||typeof b.currency!=='string'||! /^[A-Za-z]{3}$/.test(b.currency))return json({error:'INVALID_ORDER'},400);
   const total=b.total_cents,currency=b.currency.toUpperCase(),key=str(request.headers.get('idempotency-key'),120);if(!key)return json({error:'IDEMPOTENCY_KEY_REQUIRED'},400);
   const payloadHash=await orderPayloadHash(storeId,user.id,total,currency);
   const getAttempt=()=>env.DB.prepare('SELECT store_id,actor_id,payload_hash,response_json FROM native_order_attempts WHERE tenant_id=?1 AND attempt_key=?2').bind(tenant,key).first();
   const replay=old=>old.store_id===storeId&&old.actor_id===user.id&&old.payload_hash===payloadHash?new Response(old.response_json,{status:200,headers:HEADERS}):json({error:'IDEMPOTENCY_CONFLICT'},409);
   const old=await getAttempt();if(old)return replay(old);
   const legacy=await env.DB.prepare('SELECT operation FROM native_store_idempotency WHERE tenant_id=?1 AND key=?2').bind(tenant,key).first();if(legacy)return json({error:'IDEMPOTENCY_LEGACY_KEY'},409);
   const orderId=id('ord'),stamp=now(),response={order:{id:orderId,status:'pending',payment_status:'unpaid',total_cents:total,currency,revision:1},paymentsEnabled:false,itemsRecorded:false,shipmentActionPerformed:false};
   try{
    await env.DB.batch([
     env.DB.prepare("INSERT INTO native_store_orders(id,tenant_id,store_id,status,payment_status,total_cents,currency,created_at,updated_at) VALUES(?1,?2,?3,'pending','unpaid',?4,?5,?6,?6)").bind(orderId,tenant,storeId,total,currency,stamp),
     env.DB.prepare('INSERT INTO native_order_attempts(tenant_id,attempt_key,store_id,actor_id,payload_hash,response_json,created_at) VALUES(?1,?2,?3,?4,?5,?6,?7)').bind(tenant,key,storeId,user.id,payloadHash,JSON.stringify(response),stamp),
     env.DB.prepare('INSERT INTO native_store_audit_events(id,tenant_id,store_id,actor_id,action,resource_type,resource_id,metadata_json,created_at) VALUES(?1,?2,?3,?4,?5,?6,?7,?8,?9)').bind(id('evt'),tenant,storeId,user.id,'order.created','order',orderId,JSON.stringify({paymentEnabled:false,itemsRecorded:false}),stamp)
    ]);
   }catch(error){const winner=await getAttempt();if(winner)return replay(winner);throw error}
   return json(response,201);
  }
  if(resource==='orders'&&parts[5]&&parts.length===6&&request.method==='GET'){
   const orderId=parts[5],order=await env.DB.prepare("SELECT o.id,o.customer_id,o.status,o.payment_status,o.total_cents,o.currency,o.revision,o.created_at,o.updated_at,CASE WHEN EXISTS(SELECT 1 FROM native_internal_test_orders t WHERE t.order_id=o.id AND t.tenant_id=o.tenant_id AND t.store_id=o.store_id) THEN 'internal_test' ELSE 'unclassified' END order_kind FROM native_store_orders o WHERE o.id=?1 AND o.tenant_id=?2 AND o.store_id=?3").bind(orderId,tenant,storeId).first();
   if(!order)return json({error:'NOT_FOUND'},404);
   const items=await env.DB.prepare('SELECT id,variant_id,title_snapshot,quantity,unit_price_cents FROM native_store_order_items WHERE tenant_id=?1 AND store_id=?2 AND order_id=?3 ORDER BY id LIMIT 101').bind(tenant,storeId,orderId).all();
   const fulfillments=await env.DB.prepare('SELECT id,status,tracking_ref,revision,created_at,updated_at FROM native_fulfillments WHERE tenant_id=?1 AND store_id=?2 AND order_id=?3 ORDER BY created_at DESC,id LIMIT 101').bind(tenant,storeId,orderId).all();
   const itemRows=items.results||[],shipmentRows=fulfillments.results||[];
   return json({order,items:itemRows.slice(0,100),itemsHasMore:itemRows.length>100,fulfillments:shipmentRows.slice(0,100),fulfillmentsHasMore:shipmentRows.length>100,paymentsEnabled:false});
  }
  if(resource==='orders'&&parts[5]&&parts[6]==='status'&&parts.length===7&&request.method==='PATCH'){
   const orderId=parts[5],b=await readBody(request);
   if(!b||Object.keys(b).some(k=>!['revision','status','confirm'].includes(k))||!Number.isSafeInteger(b.revision)||b.revision<1||b.confirm!==true||!['processing','fulfilled','cancelled'].includes(b.status))return json({error:'INVALID_ORDER_STATUS'},400);
   const order=await env.DB.prepare('SELECT id,status,revision FROM native_store_orders WHERE id=?1 AND tenant_id=?2 AND store_id=?3').bind(orderId,tenant,storeId).first();if(!order)return json({error:'NOT_FOUND'},404);
   if(order.revision!==b.revision)return json({error:'REVISION_CONFLICT'},409);
   const allowed={pending:['processing','cancelled'],processing:['fulfilled','cancelled']};
   if(!allowed[order.status]?.includes(b.status))return json({error:'INVALID_ORDER_TRANSITION'},409);
   const stamp=now();const result=await env.DB.batch([
    env.DB.prepare('UPDATE native_store_orders SET status=?1,revision=revision+1,updated_at=?2 WHERE id=?3 AND tenant_id=?4 AND store_id=?5 AND revision=?6 AND status=?7').bind(b.status,stamp,orderId,tenant,storeId,b.revision,order.status),
    env.DB.prepare('INSERT INTO native_store_audit_events(id,tenant_id,store_id,actor_id,action,resource_type,resource_id,metadata_json,created_at) SELECT ?1,?2,?3,?4,?5,?6,?7,?8,?9 WHERE changes()=1').bind(id('evt'),tenant,storeId,user.id,'order.status.updated','order',orderId,JSON.stringify({from:order.status,to:b.status,revision:b.revision+1}),stamp)
   ]);
   if(!result[0]?.meta?.changes)return json({error:'REVISION_CONFLICT'},409);
   const updated=await env.DB.prepare('SELECT id,customer_id,status,payment_status,total_cents,currency,revision,created_at,updated_at FROM native_store_orders WHERE id=?1 AND tenant_id=?2 AND store_id=?3').bind(orderId,tenant,storeId).first();
   return json({order:updated,paymentsEnabled:false,shipmentActionPerformed:false,notificationsSent:false});
  }
  if(resource==='inventory'&&request.method==='GET'){
   const result=await env.DB.prepare('SELECT l.location_id,l.variant_id,l.quantity,l.revision,l.updated_at FROM native_inventory_levels l WHERE l.tenant_id=?1 AND l.store_id=?2 ORDER BY l.updated_at DESC LIMIT 100').bind(tenant,storeId).all();return json({levels:result.results||[]});
  }
  if(resource==='inventory'&&request.method==='POST'){
   const b=await readBody(request),variantId=str(b?.variant_id,100),locationId=str(b?.location_id,100),delta=Number(b?.delta),revision=Number(b?.revision);
   if(!variantId||!locationId||!Number.isInteger(delta)||delta===0||Math.abs(delta)>100000||!Number.isInteger(revision)||revision<1)return json({error:'INVALID_INVENTORY_ADJUSTMENT'},400);
   const variant=await env.DB.prepare('SELECT id FROM native_store_variants WHERE id=?1 AND tenant_id=?2 AND store_id=?3').bind(variantId,tenant,storeId).first();const location=await env.DB.prepare('SELECT id FROM native_inventory_locations WHERE id=?1 AND tenant_id=?2 AND store_id=?3').bind(locationId,tenant,storeId).first();if(!variant||!location)return json({error:'NOT_FOUND'},404);
   const changed=await env.DB.prepare('UPDATE native_inventory_levels SET quantity=quantity+?1,revision=revision+1,updated_at=?2 WHERE tenant_id=?3 AND store_id=?4 AND location_id=?5 AND variant_id=?6 AND revision=?7 AND quantity+?1>=0').bind(delta,now(),tenant,storeId,locationId,variantId,revision).run();
   if(!changed.meta?.changes)return json({error:'REVISION_CONFLICT_OR_INSUFFICIENT_STOCK'},409);
   await log(env.DB,tenant,storeId,user.id,'inventory.adjusted','inventory',variantId,{delta,revision:revision+1});return json({ok:true,revision:revision+1});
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
