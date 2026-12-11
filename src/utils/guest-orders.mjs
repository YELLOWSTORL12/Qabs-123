const orderStatuses = {new:['processing','cancelled'],processing:['completed','cancelled'],completed:[],cancelled:[]};
export function createDemoOrder(store, productId, quantity, orderId, timestamp) {
  if (!Number.isSafeInteger(quantity) || quantity<1 || quantity>99999) throw Error('invalid_quantity');
  if ((store.orders || []).length>=30) throw Error('order_limit');
  const product=store.products.find(item=>item.id===productId);
  if (!product || quantity>(product.quantity || 0)) throw Error('insufficient_stock');
  return {...store,products:store.products.map(item=>item.id===productId?{...item,quantity:(item.quantity||0)-quantity}:item),orders:[...(store.orders||[]),{id:orderId,productId:product.id,productName:product.name,quantity,unitPriceMinor:product.priceMinor,status:'new',createdAt:timestamp}]};
}
export function changeDemoOrderStatus(store,orderId,next) {
  const order=(store.orders||[]).find(item=>item.id===orderId);
  if(!order || !orderStatuses[order.status]?.includes(next)) throw Error('invalid_transition');
  let products=store.products;
  if(next==='cancelled') {
    const product=products.find(item=>item.id===order.productId);
    if(!product || (product.quantity||0)+order.quantity>99999) throw Error('cannot_restore_stock');
    products=products.map(item=>item.id===product.id?{...item,quantity:(item.quantity||0)+order.quantity}:item);
  }
  return {...store,products,orders:store.orders.map(item=>item.id===orderId?{...item,status:next}:item)};
}
