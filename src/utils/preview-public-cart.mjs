const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const validSlug = slug => /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug) && slug.length <= 80;
export function newDraft(randomUUID) {
  const id=randomUUID();
  if(!UUID.test(id)) throw Error('invalid_uuid');
  return {key:`preview-${id}`,email:`preview-${id}@example.invalid`,cart:{},uncertain:false};
}
export function restoreDraft(value) {
  try {
    const v=JSON.parse(value);
    if (!v || typeof v.key!=='string' || !/^preview-[0-9a-f-]{36}$/i.test(v.key) || v.email!==`${v.key}@example.invalid` || typeof v.uncertain!=='boolean' || !v.cart || Array.isArray(v.cart) || typeof v.cart!=='object') return null;
    for (const [id,qty] of Object.entries(v.cart)) if (!UUID.test(id) || !Number.isSafeInteger(qty) || qty<1 || qty>99) return null;
    if (Object.keys(v.cart).length>30) return null;
    return v;
  } catch {return null;}
}
export function changeCart(draft,id,quantity) {
  if(draft.uncertain) throw Error('checkout_unresolved');
  if (!UUID.test(id) || !Number.isSafeInteger(quantity) || quantity<0 || quantity>99) throw Error('invalid_item');
  const cart={...draft.cart}; if (quantity===0) delete cart[id]; else cart[id]=quantity;
  if(Object.keys(cart).length>30) throw Error('too_many_items');
  return {...draft,cart};
}
export function checkoutBody(draft) {
  const items=Object.entries(draft.cart).map(([product_id,quantity])=>({product_id,quantity}));
  if(!items.length) throw Error('empty_cart');
  return {customer_name:'عميل تجريبي',customer_email:draft.email,items,idempotency_key:draft.key};
}
