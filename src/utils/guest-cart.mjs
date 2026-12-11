import { createDemoOrder } from './guest-orders.mjs';

// Creates independent demo order records as one atomic workspace update.
export function createDemoCartOrders(store, items, createId, timestamp) {
  if (!store || !Array.isArray(store.products) || !Array.isArray(items) || items.length===0 || items.length>30 || typeof createId!=='function') throw Error('invalid_cart');
  if ((store.orders || []).length + items.length > 30) throw Error('order_limit');
  const products=new Map(store.products.map(p=>[p.id,p]));
  const seen=new Set();
  for (const item of items) {
    if (!item || typeof item.productId!=='string' || seen.has(item.productId) || !Number.isSafeInteger(item.quantity) || item.quantity<1 || item.quantity>99999) throw Error('invalid_cart');
    const product=products.get(item.productId);
    if (!product || item.quantity>(product.quantity||0)) throw Error('insufficient_stock');
    seen.add(item.productId);
  }
  const existingIds=new Set([store.id,...store.products.map(p=>p.id),...(store.orders || []).map(o=>o.id)]);
  const ids=items.map(()=>createId());
  for (const id of ids) {
    if (typeof id!=='string' || !/^[a-f0-9-]{36}$/.test(id) || existingIds.has(id)) throw Error('invalid_order_id');
    existingIds.add(id);
  }
  return items.reduce((next,item,index)=>createDemoOrder(next,item.productId,item.quantity,ids[index],timestamp),store);
}
