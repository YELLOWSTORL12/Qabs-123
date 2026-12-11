import React, { useState } from 'react';
import { INITIAL_STORE_TEMPLATES } from '../data/mockData.ts';

type Product = { id:string; name:string; priceMinor:number; quantity?:number };
type CartItem = {productId:string;quantity:number};
type Props = { ar:boolean; name:string; currency:string; templateId?:string; products:Product[]; busy:boolean; onCheckout:(items:CartItem[])=>Promise<boolean> };
const palettes:Record<string,{paper:string;ink:string;panel:string;border:string;accent:string}> = {
  tpl_luxury_royal:{paper:'#17283f',ink:'#ffffff',panel:'#243a55',border:'#53647a',accent:'#e3c777'},
  tpl_aqua_modern:{paper:'#004457',ink:'#ffffff',panel:'#07596b',border:'#568c98',accent:'#9de5d7'},
  tpl_minimal_fashion:{paper:'#faf8f5',ink:'#252a2a',panel:'#ffffff',border:'#d8d6d1',accent:'#004457'},
  tpl_tech_dark:{paper:'#111d2a',ink:'#ffffff',panel:'#25364a',border:'#566579',accent:'#8be4d3'},
  tpl_specialty_cafe:{paper:'#f6f0e7',ink:'#34291f',panel:'#ffffff',border:'#d8c8b8',accent:'#75421f'},
};

// Private sandbox simulation: no personal information, payment or public publishing.
export const PreviewStorefront:React.FC<Props> = ({ar,name,currency,templateId,products,busy,onCheckout}) => {
  const [screen,setScreen]=useState<'home'|'product'|'cart'>('home');
  const [productId,setProductId]=useState('');
  const [cart,setCart]=useState<Record<string,number>>({});
  const [message,setMessage]=useState('');
  const template=INITIAL_STORE_TEMPLATES.find(t=>t.id===templateId);
  const p=templateId?palettes[templateId]:undefined;
  const active=products.find(x=>x.id===productId);
  const lines=products.filter(x=>cart[x.id]>0).map(x=>({product:x,quantity:cart[x.id]}));
  const count=lines.reduce((sum,x)=>sum+x.quantity,0);
  const total=lines.reduce((sum,x)=>sum+x.product.priceMinor*x.quantity,0);
  const change=(id:string,amount:number)=>{setCart(prev=>{const next={...prev};if(amount<=0)delete next[id];else next[id]=amount;return next;});setMessage('');};
  const checkout=async()=>{if(!lines.length || busy)return;const ok=await onCheckout(lines.map(x=>({productId:x.product.id,quantity:x.quantity})));if(ok){setCart({});setMessage(ar?'أُنشئت الطلبات التجريبية وخصمت الكميات من المخزون التجريبي. لم يُنفذ أي دفع.':'Demo orders created and demo stock updated. No payment was made.');}};
  if(!template || !p)return <p className="leading-7">{ar?'احفظ قالباً لهذا المتجر أولاً.':'Save a template for this store first.'} <a href="#/workspace/templates" className="font-bold text-teal-700 underline dark:text-teal-300">{ar?'اختيار قالب':'Choose a template'}</a></p>;
  const outline='min-h-11 rounded-md border px-4 py-2 text-sm font-bold focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 disabled:opacity-50';
  return <section aria-label={ar?'واجهة المتجر التجريبية':'Demo storefront'} className="overflow-hidden rounded-xl border" style={{backgroundColor:p.paper,color:p.ink,borderColor:p.border}}>
    <div className="flex flex-wrap items-center justify-between gap-4 border-b px-5 py-4 sm:px-8" style={{borderColor:p.border}}>
      <strong className="break-words text-lg">{name}</strong><div className="flex flex-wrap gap-2"><button type="button" onClick={()=>setScreen('home')} className={outline} style={{borderColor:p.border}}>{ar?'الرئيسية':'Home'}</button><button type="button" onClick={()=>setScreen('cart')} className={outline} style={{borderColor:p.border}}>{ar?'السلة التجريبية':'Demo cart'} ({count})</button></div>
    </div>
    {screen==='home' && <>
      <div className="grid items-center gap-6 p-5 sm:p-8 md:grid-cols-2">
        <div className="max-w-xl"><p className="text-sm font-bold" style={{color:p.accent}}>{ar?template.categoryAr:template.categoryEn}</p><h2 className="mt-3 break-words text-3xl font-black leading-tight sm:text-4xl">{name}</h2><p className="mt-4 max-w-prose leading-7">{ar?template.descriptionAr:template.descriptionEn}</p><span className="mt-5 inline-block border px-3 py-2 text-sm font-bold" style={{borderColor:p.border}}>{ar?'معاينة تجريبية غير منشورة':'Unpublished demo preview'}</span></div>
        <img className="h-56 w-full rounded-lg object-cover sm:h-64" src={template.previewImage} alt={ar?'صورة توضيحية لتصميم القالب':'Illustrative template image'} />
      </div>
      <div className="border-t px-5 py-6 sm:px-8" style={{borderColor:p.border}}>
        <h3 className="text-xl font-bold">{ar?'المنتجات التجريبية':'Demo products'}</h3>
        {products.length===0?<p className="mt-3 leading-7">{ar?'لا توجد منتجات تجريبية بعد. أضف منتجات من لوحة التحكم لتظهر هنا.':'No demo products yet. Add products in the dashboard to show them here.'}</p>:<ul className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{products.map(item=><li key={item.id} className="min-w-0 rounded-lg border p-4" style={{backgroundColor:p.panel,borderColor:p.border}}><strong className="block break-words leading-6">{item.name}</strong><p className="mt-2 text-sm font-bold">{(item.priceMinor/100).toFixed(2)} {currency}</p><p className="mt-1 text-sm">{ar?'الكمية التجريبية':'Demo quantity'}: {item.quantity||0}</p><button type="button" className={outline+' mt-3'} style={{borderColor:p.border}} onClick={()=>{setProductId(item.id);setScreen('product');setMessage('');}}>{ar?'تفاصيل المنتج':'Product details'}</button></li>)}</ul>}
      </div>
    </>}
    {screen==='product' && active && <div className="space-y-4 px-5 py-7 sm:px-8"><h2 className="break-words text-2xl font-bold">{active.name}</h2><p className="font-bold">{(active.priceMinor/100).toFixed(2)} {currency}</p><p>{ar?'المتاح للتجربة':'Demo stock'}: {active.quantity||0}</p><p className="text-sm">{ar?'السعر والمخزون بيانات تجريبية فقط.':'Price and stock are sample data only.'}</p><div className="flex flex-wrap gap-3"><button type="button" disabled={busy || (cart[active.id]||0)>=(active.quantity||0)} className={outline} style={{borderColor:p.border,backgroundColor:p.panel}} onClick={()=>{change(active.id,(cart[active.id]||0)+1);setMessage(ar?'أضيف منتج تجريبي إلى السلة.':'Demo product added to cart.');}}>{ar?'أضف للسلة التجريبية':'Add to demo cart'}</button><button type="button" className={outline} style={{borderColor:p.border}} onClick={()=>setScreen('home')}>{ar?'العودة للمنتجات':'Back to products'}</button></div>{message && <p role="status">{message}</p>}</div>}
    {screen==='cart' && <div className="space-y-5 px-5 py-7 sm:px-8"><h2 className="text-2xl font-bold">{ar?'السلة التجريبية':'Demo cart'}</h2><p className="leading-7">{ar?'لا يُطلب دفع أو بيانات عميل. يُنشأ طلب تجريبي مستقل لكل منتج عند التأكيد.':'No payment or customer data is requested. Confirmation creates a separate demo order for each product.'}</p>{message && <p role="status">{message}</p>}
      {!lines.length?<p>{ar?'السلة التجريبية فارغة.':'The demo cart is empty.'}</p>:<><ul className="space-y-3">{lines.map(({product,quantity})=><li key={product.id} className="flex flex-wrap items-center justify-between gap-3 rounded-lg border p-4" style={{backgroundColor:p.panel,borderColor:p.border}}><div className="min-w-0"><strong className="block break-words">{product.name}</strong><span className="text-sm">{(product.priceMinor/100).toFixed(2)} {currency}</span></div><div className="flex flex-wrap items-center gap-2"><button type="button" aria-label={(ar?'تقليل كمية ':'Decrease quantity of ')+product.name} disabled={busy} className={outline} style={{borderColor:p.border}} onClick={()=>change(product.id,quantity-1)}>−</button><span aria-label={ar?'الكمية':'Quantity'}>{quantity}</span><button type="button" aria-label={(ar?'زيادة كمية ':'Increase quantity of ')+product.name} disabled={busy || quantity>=(product.quantity||0)} className={outline} style={{borderColor:p.border}} onClick={()=>change(product.id,quantity+1)}>+</button><button type="button" disabled={busy} className={outline} style={{borderColor:p.border}} onClick={()=>change(product.id,0)}>{ar?'حذف':'Remove'}</button></div></li>)}</ul><p className="text-lg font-bold">{ar?'الإجمالي التجريبي':'Demo total'}: {(total/100).toFixed(2)} {currency}</p><button type="button" disabled={busy} className={outline} style={{borderColor:p.border,backgroundColor:p.panel}} onClick={checkout}>{ar?'تأكيد الطلبات التجريبية':'Confirm demo orders'}</button></>}
      <div><button type="button" className={outline} style={{borderColor:p.border}} onClick={()=>setScreen('home')}>{ar?'العودة للمنتجات':'Back to products'}</button></div>
    </div>}
  </section>;
};
