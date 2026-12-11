// Public storefront and guest checkout for the isolated QABS Preview API.
// Prices and stock are always read from D1; the browser cannot set totals or payment state.
export function createPublicStorefrontHandler({ json, readJson, normalizeEmail, originAllowed }) {
  async function storefront(db, slug) {
    return db.prepare("SELECT id,name,slug FROM stores WHERE slug=? AND status='published'").bind(slug).first();
  }
  async function catalog(db, storeId) {
    const result = await db.prepare("SELECT id,title,description,sku,category,product_type,price_cents,stock,currency FROM store_products WHERE store_id=? AND status='published' AND (product_type='digital' OR stock>0) ORDER BY created_at DESC LIMIT 100").bind(storeId).all();
    return result.results || [];
  }
  async function replay(db, storeId, key, name, email, country, quantities) {
    const prior = await db.prepare('SELECT id,order_number,total_minor,currency,payment_status,fulfillment_status,created_at,customer_name,customer_email,customer_country FROM store_orders WHERE store_id=? AND idempotency_key=?').bind(storeId,key).first();
    if (!prior) return null;
    const result = await db.prepare('SELECT product_id,quantity,title_snapshot,unit_price_minor,total_minor FROM store_order_items WHERE order_id=?').bind(prior.id).all();
    const items = result.results || [];
    const sameItems = items.length === quantities.size && items.every(item => quantities.get(item.product_id) === item.quantity);
    if (prior.customer_name !== name || prior.customer_email !== email || (prior.customer_country ?? null) !== country || !sameItems) return json({error:'idempotency_key_conflict'},409);
    const { customer_name, customer_email, customer_country, ...order } = prior;
    return json({order,items:items.map(item=>({title:item.title_snapshot,quantity:item.quantity,unit_price_minor:item.unit_price_minor,total_minor:item.total_minor})),replayed:true});
  }
  return async function handlePublicStorefront(request, env, path) {
    const match = path.match(/^\/public\/stores\/([a-z0-9-]+)(?:\/products\/([A-Za-z0-9-]+))?(?:\/orders)?$/);
    if (!match) return null;
    if (!env.DB) return json({error:'database_unavailable'},503);
    const slug = match[1];
    const store = await storefront(env.DB, slug);
    if (!store) return json({error:'store_not_found'},404);
    if (request.method === 'GET' && path === `/public/stores/${slug}`) {
      return json({store,products:await catalog(env.DB,store.id)});
    }
    if (request.method === 'GET' && match[2]) {
      const product = await env.DB.prepare("SELECT id,title,description,sku,category,product_type,price_cents,stock,currency FROM store_products WHERE id=? AND store_id=? AND status='published'").bind(match[2],store.id).first();
      return product ? json({product}) : json({error:'product_not_found'},404);
    }
    if (request.method !== 'POST' || !path.endsWith('/orders')) return json({error:'method_not_allowed'},405,{Allow:'GET, POST'});
    if (!originAllowed(request,env)) return json({error:'origin_not_allowed'},403);
    const data = await readJson(request,12000);
    const name = typeof data?.customer_name==='string' ? data.customer_name.trim() : '';
    const email = normalizeEmail(data?.customer_email);
    const country = typeof data?.customer_country==='string' ? data.customer_country.trim().slice(0,80) : null;
    const items = Array.isArray(data?.items) ? data.items : [];
    const key = String(data?.idempotency_key || request.headers.get('Idempotency-Key') || '').trim();
    if (name.length<2 || name.length>160 || !email || !items.length || items.length>30 || !/^[A-Za-z0-9._:-]{12,128}$/.test(key)) return json({error:'invalid_checkout'},400);
    const quantities = new Map();
    for (const item of items) {
      const id=String(item?.product_id || '');
      const qty=Number(item?.quantity);
      if (!/^[A-Za-z0-9-]{36}$/.test(id) || !Number.isSafeInteger(qty) || qty<1 || qty>99) return json({error:'invalid_checkout_item'},400);
      quantities.set(id,(quantities.get(id)||0)+qty);
    }
    const existing = await replay(env.DB,store.id,key,name,email,country,quantities);
    if (existing) return existing;
    const lines=[];
    for (const [id,quantity] of quantities) {
      const p=await env.DB.prepare("SELECT id,title,sku,product_type,price_cents,stock,currency FROM store_products WHERE id=? AND store_id=? AND status='published'").bind(id,store.id).first();
      if (!p) return json({error:'product_unavailable',product_id:id},409);
      if (p.product_type!=='digital' && p.stock<quantity) return json({error:'insufficient_stock',product_id:id,available:p.stock},409);
      lines.push({...p,quantity,lineTotal:p.price_cents*quantity});
    }
    const currency=String(lines[0]?.currency || 'USD').toUpperCase();
    if (lines.some(line=>line.currency!==currency)) return json({error:'mixed_currency_not_supported'},409);
    const subtotal=lines.reduce((sum,line)=>sum+line.lineTotal,0);
    if (!Number.isSafeInteger(subtotal) || subtotal<0) return json({error:'invalid_order_total'},400);
    const now=new Date().toISOString(), customerId=crypto.randomUUID(), orderId=crypto.randomUUID();
    const orderNumber=`QBS-${Date.now().toString(36).toUpperCase()}-${crypto.randomUUID().slice(0,6).toUpperCase()}`;
    const statements=[
      env.DB.prepare("INSERT INTO store_customers(id,store_id,name,email,country,orders_count,total_spent_minor,last_order_at,created_at,updated_at) VALUES(?,?,?,?,?,0,0,?,?,?) ON CONFLICT(store_id,email) DO UPDATE SET name=excluded.name,country=excluded.country,updated_at=excluded.updated_at").bind(customerId,store.id,name,email,country,now,now,now),
      env.DB.prepare("INSERT INTO store_orders(id,store_id,customer_id,order_number,customer_name,customer_email,customer_country,currency,subtotal_minor,discount_minor,shipping_minor,tax_minor,total_minor,payment_gateway,payment_status,fulfillment_status,idempotency_key,created_at,updated_at) VALUES(?,?,(SELECT id FROM store_customers WHERE store_id=? AND email=?),?,?,?,?,?,?,0,0,0,?,NULL,'pending','unfulfilled',?,?,?)").bind(orderId,store.id,store.id,email,orderNumber,name,email,country,currency,subtotal,subtotal,key,now,now)
    ];
    for (const line of lines) {
      if (line.product_type!=='digital') {
        statements.push(env.DB.prepare("UPDATE store_products SET stock=stock-?,revision=revision+1,updated_at=? WHERE id=? AND store_id=? AND status='published' AND stock>=?").bind(line.quantity,now,line.id,store.id,line.quantity));
        // A failed conditional decrement deliberately violates NOT NULL and rolls back the D1 batch.
        statements.push(env.DB.prepare("INSERT INTO store_order_status_history(id,order_id,note) SELECT 'stock_race_lost',NULL,'stock_race_lost' WHERE changes()=0"));
      }
      statements.push(env.DB.prepare("INSERT INTO store_order_items(id,order_id,product_id,title_snapshot,sku_snapshot,quantity,unit_price_minor,total_minor,created_at) VALUES(?,?,?,?,?,?,?,?,?)").bind(crypto.randomUUID(),orderId,line.id,line.title,line.sku,line.quantity,line.price_cents,line.lineTotal,now));
      if (line.product_type!=='digital') statements.push(env.DB.prepare("INSERT INTO store_inventory_movements(id,store_id,product_id,actor_user_id,quantity_delta,reason,reference_type,reference_id,note,created_at) VALUES(?,?,?,NULL,?,'sale','order',?,'Public storefront checkout',?)").bind(crypto.randomUUID(),store.id,line.id,-line.quantity,orderId,now));
    }
    statements.push(env.DB.prepare("UPDATE store_customers SET orders_count=orders_count+1,total_spent_minor=total_spent_minor+?,last_order_at=?,updated_at=? WHERE id=(SELECT customer_id FROM store_orders WHERE id=?)").bind(subtotal,now,now,orderId));
    statements.push(env.DB.prepare("INSERT INTO store_order_status_history(id,order_id,actor_user_id,payment_status,fulfillment_status,note,created_at) VALUES(?,?,NULL,'pending','unfulfilled','Guest checkout',?)").bind(crypto.randomUUID(),orderId,now));
    try { await env.DB.batch(statements); }
    catch (error) {
      const retry=await replay(env.DB,store.id,key,name,email,country,quantities);
      if (retry) return retry;
      return json({error:'checkout_conflict_or_stock_changed'},409);
    }
    const order=await env.DB.prepare('SELECT id,order_number,total_minor,currency,payment_status,fulfillment_status,created_at FROM store_orders WHERE id=?').bind(orderId).first();
    return json({order,items:lines.map(line=>({title:line.title,quantity:line.quantity,unit_price_minor:line.price_cents,total_minor:line.lineTotal})),message:'Order created; payment remains pending.'},201);
  };
}
