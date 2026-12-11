import React, {useEffect, useState} from 'react';
import {changeCart,checkoutBody,newDraft,restoreDraft} from '../utils/preview-public-cart.mjs';

type Product={id:string;title:string;description:string|null;price_cents:number;stock:number;currency:string;product_type:string};
type Shop={store:{name:string};products:Product[]};
type Draft={key:string;email:string;cart:Record<string,number>;uncertain:boolean};
type Receipt={order:{order_number:string;total_minor:number;currency:string};replayed?:boolean};
const button='rounded-lg border border-teal-700 px-4 py-2 font-bold disabled:opacity-50';
export function PublicPreviewShop({slug}:{slug:string}) {
  const storageKey=`qabs-public-preview-cart:${slug}`;
  const [shop,setShop]=useState<Shop|null>(null),[error,setError]=useState(''),[busy,setBusy]=useState(false),[receipt,setReceipt]=useState<Receipt|null>(null);
  const [draft,setDraft]=useState<Draft|null>(()=>{try{return restoreDraft(sessionStorage.getItem(storageKey)) || newDraft(()=>crypto.randomUUID());}catch{return null;}});
  const persist=(next:Draft)=>{try{sessionStorage.setItem(storageKey,JSON.stringify(next));setDraft(next);return true;}catch{setError('تعذر حفظ بيانات التجربة في المتصفح. فعّل التخزين قبل المتابعة.');return false;}};
  const load=async()=>{try{const r=await fetch(`/studio/api/public/stores/${encodeURIComponent(slug)}`,{cache:'no-store'});if(!r.ok)throw Error('catalog');const j=await r.json();if(!j.store || !Array.isArray(j.products))throw Error('catalog');setShop(j);}catch{setError('المتجر غير متاح أو غير منشور في بيئة التجربة.');}};
  useEffect(()=>{void load();},[slug]);
  const change=(id:string,quantity:number)=>{if(!draft)return;try{if(persist(changeCart(draft,id,quantity)))setError('');}catch{setError('تعذر تعديل السلة.');}};
  const submit=async()=>{if(!draft || busy)return;let body;try{body=checkoutBody(draft);}catch{setError('السلة فارغة.');return;}
    const locked={...draft,uncertain:true}; if(!persist(locked))return;setBusy(true);setError('');
    try{const r=await fetch(`/studio/api/public/stores/${encodeURIComponent(slug)}/orders`,{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
      const j=await r.json();
      if(!r.ok){if(!draft.uncertain && r.status>=400 && r.status<500 && ['invalid_checkout','invalid_checkout_item','product_unavailable','insufficient_stock','mixed_currency_not_supported','invalid_order_total'].includes(j.error)){persist({...locked,uncertain:false});setError('لم يُنشأ الطلب. راجع الكميات وحاول مجدداً.');void load();}else setError('لم تتأكد نتيجة الطلب. أعد المحاولة بنفس السلة لتجنب التكرار.');return;}
      if(!j.order?.order_number || !Number.isSafeInteger(j.order.total_minor) || typeof j.order.currency!=='string')throw Error('invalid_response');
      const fresh=newDraft(()=>crypto.randomUUID());if(!persist(fresh))return;setReceipt(j);void load();
    }catch{setError('لم تتأكد نتيجة الطلب. أعد المحاولة بنفس السلة لتجنب التكرار.');}finally{setBusy(false);}
  };
  const abandon=()=>{if(!draft || !draft.uncertain || !window.confirm('قد يكون الطلب السابق قد أُنشئ. بدء سلة جديدة قد ينشئ طلباً إضافياً. هل تريد المتابعة؟'))return;if(persist(newDraft(()=>crypto.randomUUID())))setError('');};
  return <main dir="rtl" className="mx-auto max-w-5xl space-y-6 p-5 text-slate-900">
    <div role="status" className="rounded-lg bg-amber-100 p-4">تجربة معزولة ببيانات وهمية فقط. لا تدخل بيانات شخصية. لا يُحصّل أي دفع ولا يتم شحن حقيقي.</div>
    <h1 className="text-2xl font-bold">{shop?.store.name || 'المتجر التجريبي'}</h1>
    {error && <p role="alert" className="rounded-lg bg-red-50 p-3 text-red-900">{error}</p>}
    {!draft && <p role="alert">تعذر فتح تخزين المتصفح اللازم لمنع تكرار الطلب.</p>}
    {receipt && <p role="status" className="rounded-lg bg-green-50 p-3">تم إنشاء الطلب التجريبي {receipt.order.order_number}، بقيمة {(receipt.order.total_minor/100).toFixed(2)} {receipt.order.currency}. الدفع معلّق ولم يُحصّل.</p>}
    {shop && draft && <><section><h2 className="text-xl font-bold">المنتجات</h2>{!shop.products.length && <p>لا توجد منتجات متاحة.</p>}<ul className="grid gap-3 sm:grid-cols-2">{shop.products.map(p=><li key={p.id} className="rounded-lg border p-4"><h3 className="font-bold">{p.title}</h3><p>{p.description}</p><p>{(p.price_cents/100).toFixed(2)} {p.currency}</p><p>{p.product_type==='digital'?'منتج رقمي':`المتاح: ${p.stock}`}</p><button type="button" className={button} disabled={busy || draft.uncertain || (draft.cart[p.id]||0)>=Math.min(99,p.product_type==='digital'?99:p.stock)} onClick={()=>change(p.id,(draft.cart[p.id]||0)+1)}>إضافة للسلة</button></li>)}</ul></section>
      <section><h2 className="text-xl font-bold">السلة التجريبية</h2>{!Object.keys(draft.cart).length && <p>السلة فارغة.</p>}<ul>{Object.entries(draft.cart).map(([id,q])=>{const p=shop.products.find(x=>x.id===id);return <li key={id} className="flex items-center gap-3 py-2"><span>{p?.title || 'منتج لم يعد متاحاً'} × {q}</span><button type="button" className={button} disabled={busy || draft.uncertain} onClick={()=>change(id,q-1)}>تقليل</button><button type="button" className={button} disabled={busy || draft.uncertain} onClick={()=>change(id,0)}>حذف</button></li>;})}</ul>
      <p>يحسب الخادم السعر النهائي والمخزون عند إنشاء الطلب، دون دفع.</p><button type="button" className={button} disabled={busy || !Object.keys(draft.cart).length} onClick={submit}>{draft.uncertain?'إعادة محاولة الطلب نفسه':'إنشاء طلب تجريبي'}</button>{draft.uncertain && <button type="button" className={button} disabled={busy} onClick={abandon}>بدء سلة جديدة</button>}</section></>}
  </main>;
}
