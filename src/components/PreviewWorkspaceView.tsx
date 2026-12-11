import React, { useEffect, useState } from 'react';
import { useApp } from '../context/AppContext.tsx';
import { PreviewShippingCalculator } from './PreviewShippingCalculator.tsx';
import { PreviewQabsTemplates } from './PreviewQabsTemplates.tsx';
import { PreviewStorefront } from './PreviewStorefront.tsx';
import { createDemoOrder, changeDemoOrderStatus } from '../utils/guest-orders.mjs';
import { createDemoCartOrders } from '../utils/guest-cart.mjs';
import { INTRO_ORIGIN, READY, receivePreviewDraft } from '../utils/preview-transfer.mjs';

type Product = {id:string; name:string; priceMinor:number; quantity?:number; categoryId?:string};
type Order = {id:string; productId:string; productName:string; quantity:number; unitPriceMinor:number; status:'new'|'processing'|'completed'|'cancelled'; createdAt:string};
type SetupDraft = {schemaVersion:number;name:string;description:string;designNotes:string;country:string;kind:string|null;design:string|null;domain:string|null;currency:string|null;products:string[];sources:string[];payment:string[];shipping:string[]};
type Category = {id:string;name:string};
type Store = {id:string; name:string; country:string; currency:string; products:Product[]; orders?:Order[]; setupDraft?:SetupDraft; templateId?:string;categories?:Category[]};
type Workspace = {stores:Store[]};
type Snapshot = {workspace:Workspace; revision:number; expiresAt:number};
const intro = 'https://qabs-stores-intro-preview-20261210.httpsstagingqabs1store.workers.dev/';
const titles: Record<string,[string,string]> = {categories:['التصنيفات','Categories'],setup:['تجهيز المتجر','Store setup'],storefront:['واجهة المتجر التجريبية','Demo storefront'],templates:['قوالب قبس','QABS templates'],overview:['الرئيسية','Overview'],stores:['متاجري','My stores'],'create-store':['إنشاء متجر','Create store'],products:['المنتجات','Products'],inventory:['المخزون','Inventory'],orders:['الطلبات','Orders'],import:['استيراد مواصفات تجريبية','Import demo setup'],customers:['العملاء','Customers'],payments:['الدفع','Payments'],shipping:['الشحن','Shipping']};
const input='w-full min-h-11 rounded-lg border border-slate-300 bg-white px-3 py-2 text-slate-900';
const button='min-h-11 rounded-lg bg-[#004457] px-5 py-2 font-bold text-white disabled:opacity-50';

const SetupProgress: React.FC<{store:Store; ar:boolean; selectStore:()=>void}> = ({store,ar,selectStore}) => {
  const hasProducts=store.products.length>0;
  const hasStock=store.products.some(product=>(product.quantity || 0)>0);
  const steps=[
    {done:!!store.templateId,ar:'اختيار القالب',en:'Choose a template',href:'#/workspace/templates'},
    {done:hasProducts,ar:'إضافة المنتجات',en:'Add products',href:'#/workspace/products'},
    {done:hasStock,ar:'تحديد كمية متاحة لمنتج',en:'Set available stock for a product',href:'#/workspace/inventory'},
  ];
  return <section aria-label={ar?'خطوات تجهيز المتجر التجريبي':'Demo store setup steps'} className="mt-4 rounded-lg bg-[#f5f7f5] p-4 text-[#17283f]">
    <h2 className="font-bold">{ar?'خطوات تجهيز المتجر التجريبي':'Demo store setup steps'}</h2>
    <p className="mt-1 text-sm">{ar?'للتجربة فقط؛ هذه الخطوات لا تنشر متجراً أو تفعّل الدفع.':'For testing only; these steps do not publish a store or activate payments.'}</p>
    <ol className="mt-3 space-y-2">{steps.map(step=><li key={step.href} className="flex flex-wrap items-center justify-between gap-2 text-sm"><span>{step.done?'✓':'○'} {ar?step.ar:step.en} — {step.done?(ar?'مكتمل':'Done'):(ar?'لم يكتمل':'Not done')}</span><a href={step.href} onClick={selectStore} className="inline-flex min-h-11 items-center font-bold text-teal-800 underline">{step.done?(ar?'تعديل':'Edit'):(ar?'ابدأ':'Start')}</a></li>)}</ol>
    <a href="#/workspace/storefront" onClick={selectStore} className="mt-2 inline-flex min-h-11 items-center rounded-lg border border-teal-700 px-4 py-2 font-bold text-teal-800 underline">{ar?'فتح واجهة المتجر والسلة التجريبية':'Open demo storefront and cart'}</a>
  </section>;
};

export const PreviewWorkspaceView: React.FC<{section:string}> = ({section}) => {
  const {language} = useApp(); const ar=language==='ar';
  const [snapshot,setSnapshot]=useState<Snapshot|null>(null); const [busy,setBusy]=useState(false);
  const [error,setError]=useState(''); const [name,setName]=useState(''); const [country,setCountry]=useState('اليمن');
  const [currency,setCurrency]=useState('YER'); const [storeId,setStoreId]=useState('');
  const [productName,setProductName]=useState(''); const [price,setPrice]=useState(''); const [categoryName,setCategoryName]=useState('');
  const [productId,setProductId]=useState(''); const [orderQuantity,setOrderQuantity]=useState('1');
  const [draft,setDraft]=useState<SetupDraft|null>(null); const [importCountry,setImportCountry]=useState(''); const [importCurrency,setImportCurrency]=useState('');
  useEffect(()=>{ let live=true;
    fetch('/preview-guest/session',{method:'POST',credentials:'same-origin',cache:'no-store'}).then(async response=>{
      if(!response.ok) throw Error('session'); const data=await response.json();
      if(live){setSnapshot(data);setStoreId(data.workspace.stores[0]?.id || '');}
    }).catch(()=>{if(live)setError(ar?'تعذر فتح مساحة التجربة. أعد تحميل الصفحة.':'Could not open the preview workspace. Reload the page.');});
    return ()=>{live=false;};
  },[ar]);
  useEffect(()=>{ if(section!=='import' || !window.opener)return;
    const opener=window.opener; let received=false;
    const onMessage=(event:MessageEvent)=>{if(received)return;const incoming=receivePreviewDraft(event,opener) as SetupDraft|null;if(!incoming)return;
      received=true;setDraft(incoming);setImportCountry(incoming.country || '');setImportCurrency(incoming.currency || '');window.opener=null;
    };
    window.addEventListener('message',onMessage);opener.postMessage({type:READY},INTRO_ORIGIN);
    return ()=>window.removeEventListener('message',onMessage);
  },[section]);
  const save=async(workspace:Workspace) => {
    if(!snapshot || busy) return false; setBusy(true); setError('');
    try {
      const response=await fetch('/preview-guest/workspace',{method:'PUT',credentials:'same-origin',cache:'no-store',headers:{'Content-Type':'application/json'},body:JSON.stringify({revision:snapshot.revision,workspace})});
      if(!response.ok) throw Error(String(response.status));
      setSnapshot(await response.json()); return true;
    } catch { setError(ar?'تعذر الحفظ أو تغيرت البيانات في تبويب آخر. أعد تحميل الصفحة قبل المحاولة مجدداً.':'Could not save or the workspace changed in another tab. Reload before trying again.'); return false; }
    finally {setBusy(false);}
  };
  const create=async(e:React.FormEvent)=>{e.preventDefault(); if(!snapshot || !name.trim() || !country.trim() || snapshot.workspace.stores.length>=3) return;
    const item:Store={id:crypto.randomUUID(),name:name.trim(),country:country.trim(),currency,products:[],orders:[]};
    if(await save({stores:[...snapshot.workspace.stores,item]})){setName('');setStoreId(item.id);window.location.hash='#/workspace/stores';}
  };
  const importDraft=async(e:React.FormEvent)=>{e.preventDefault();if(!snapshot || !draft || !importCountry.trim() || !['YER','SAR','USD','AED'].includes(importCurrency) || snapshot.workspace.stores.length>=3)return;
    const setupDraft={...draft,country:importCountry.trim(),currency:importCurrency};
    const item:Store={id:crypto.randomUUID(),name:draft.name,country:importCountry.trim(),currency:importCurrency,products:[],orders:[],setupDraft};
    if(await save({stores:[...snapshot.workspace.stores,item]})){setStoreId(item.id);setDraft(null);window.location.hash='#/workspace/stores';}
  };
  const addProduct=async(e:React.FormEvent<HTMLFormElement>)=>{e.preventDefault(); const categoryId=String(new FormData(e.currentTarget).get('categoryId') || ''); if(!snapshot || !productName.trim() || !/^\d{1,7}(?:\.\d{1,2})?$/.test(price)) return;
    const minor=Math.round(Number(price)*100); if(minor>100000000) return;
    const current=snapshot.workspace.stores.find(s=>s.id===storeId); if(!current || current.products.length>=40 || (categoryId && !(current.categories || []).some(c=>c.id===categoryId)))return;
    const next=snapshot.workspace.stores.map(s=>s.id===storeId?{...s,products:[...s.products,{id:crypto.randomUUID(),name:productName.trim(),priceMinor:minor,quantity:0,...(categoryId?{categoryId}:{})}]}:s);
    if(await save({stores:next})){setProductName('');setPrice('');}
  };
  const editProduct=async(e:React.FormEvent<HTMLFormElement>,id:string)=>{e.preventDefault(); if(!snapshot || busy)return;
    const values=new FormData(e.currentTarget), nextName=String(values.get('name') || '').trim(), nextPrice=String(values.get('price') || '');
    if(!nextName || nextName.length>100 || !/^\d{1,7}(?:\.\d{1,2})?$/.test(nextPrice))return;
    const minor=Math.round(Number(nextPrice)*100);if(minor>100000000)return;
    const store=snapshot.workspace.stores.find(s=>s.id===storeId), categoryId=String(values.get('categoryId') || '');
    if(!store?.products.some(p=>p.id===id) || (categoryId && !(store.categories || []).some(c=>c.id===categoryId)))return;
    await save({stores:snapshot.workspace.stores.map(s=>s.id===storeId?{...s,products:s.products.map(p=>{if(p.id!==id)return p;const {categoryId:oldCategory,...rest}=p;return {...rest,name:nextName,priceMinor:minor,...(categoryId?{categoryId}:{})}})}:s)});
  };
  const addCategory=async(e:React.FormEvent)=>{e.preventDefault();if(!snapshot || !categoryName.trim() || categoryName.trim().length>60)return;
    const store=snapshot.workspace.stores.find(s=>s.id===storeId);if(!store || (store.categories || []).length>=30)return;
    if((store.categories || []).some(c=>c.name.trim().toLocaleLowerCase()===categoryName.trim().toLocaleLowerCase())){setError(ar?'اسم التصنيف موجود في هذا المتجر.':'This category already exists in this store.');return;}
    const item={id:crypto.randomUUID(),name:categoryName.trim()};
    if(await save({stores:snapshot.workspace.stores.map(s=>s.id===storeId?{...s,categories:[...(s.categories || []),item]}:s)}))setCategoryName('');
  };
  const removeCategory=async(id:string)=>{if(!snapshot)return;const store=snapshot.workspace.stores.find(s=>s.id===storeId);if(!store || !(store.categories || []).some(c=>c.id===id))return;
    if(store.products.some(p=>p.categoryId===id)){setError(ar?'انقل المنتجات إلى تصنيف آخر أو أزل تصنيفها قبل الحذف.':'Move or unassign products before deleting this category.');return;}
    if(!window.confirm(ar?'حذف هذا التصنيف التجريبي؟':'Delete this demo category?'))return;
    await save({stores:snapshot.workspace.stores.map(s=>s.id===storeId?{...s,categories:(s.categories || []).filter(c=>c.id!==id)}:s)});
  };
  const removeProduct=async(id:string)=>{if(!snapshot)return; const store=snapshot.workspace.stores.find(s=>s.id===storeId);
    if((store?.orders || []).some(o=>o.productId===id && ['new','processing'].includes(o.status))){setError(ar?'أكمل الطلبات المرتبطة بالمنتج أو ألغها أولاً.':'Complete or cancel this product’s open demo orders first.');return;}
    if(!window.confirm(ar?'حذف هذا المنتج التجريبي؟':'Delete this demo product?'))return;
    await save({stores:snapshot.workspace.stores.map(s=>s.id===storeId?{...s,products:s.products.filter(p=>p.id!==id)}:s)});
  };
  const removeStore=async(id:string)=>{if(!snapshot || !window.confirm(ar?'حذف المتجر التجريبي وكل بياناته؟':'Delete this demo store and all its data?'))return;
    const rest=snapshot.workspace.stores.filter(s=>s.id!==id); if(await save({stores:rest}) && storeId===id)setStoreId(rest[0]?.id || '');
  };
  const updateStock=async(e:React.FormEvent<HTMLFormElement>,id:string)=>{e.preventDefault();if(!snapshot)return;
    const q=Number(new FormData(e.currentTarget).get('quantity')); if(!Number.isSafeInteger(q)||q<0||q>99999)return;
    await save({stores:snapshot.workspace.stores.map(s=>s.id===storeId?{...s,products:s.products.map(p=>p.id===id?{...p,quantity:q}:p)}:s)});
  };
  const addOrder=async(e:React.FormEvent)=>{e.preventDefault();if(!snapshot)return;const store=snapshot.workspace.stores.find(s=>s.id===storeId);if(!store)return;
    try {const choice=productId && store.products.some(p=>p.id===productId)?productId:store.products[0]?.id;const next=createDemoOrder(store,choice,Number(orderQuantity),crypto.randomUUID(),new Date().toISOString());
      if(await save({stores:snapshot.workspace.stores.map(s=>s.id===storeId?next:s)}))setOrderQuantity('1');
    } catch {setError(ar?'تحقق من توفر المخزون والكمية، والحد الأقصى 30 طلباً تجريبياً.':'Check stock and quantity; the limit is 30 demo orders.');}
  };
  const changeOrder=async(id:string,status:'processing'|'completed'|'cancelled')=>{if(!snapshot)return;const store=snapshot.workspace.stores.find(s=>s.id===storeId);if(!store)return;
    try {const next=changeDemoOrderStatus(store,id,status);await save({stores:snapshot.workspace.stores.map(s=>s.id===storeId?next:s)});}
    catch {setError(ar?'تعذر تحديث الطلب أو إعادة المخزون.':'Could not update the order or restore stock.');}
  };
  const checkoutDemoCart=async(items:{productId:string;quantity:number}[])=>{if(!snapshot || !selected)return false;
    try {const next=createDemoCartOrders(selected,items,()=>crypto.randomUUID(),new Date().toISOString());
      return await save({stores:snapshot.workspace.stores.map(s=>s.id===selected.id?next:s)});
    } catch {setError(ar?'تعذر تأكيد السلة. تحقق من المخزون وحد الطلبات التجريبية.':'Could not confirm the cart. Check demo stock and the order limit.');return false;}
  };
  const saveTemplate=async(templateId:string)=>{if(!snapshot || !selected || !['tpl_luxury_royal','tpl_aqua_modern','tpl_minimal_fashion','tpl_tech_dark','tpl_specialty_cafe'].includes(templateId))return;
    await save({stores:snapshot.workspace.stores.map(s=>s.id===selected.id?{...s,templateId}:s)});
  };
  const reset=async()=>{if(!window.confirm(ar?'مسح بيانات التجربة من هذا المتصفح؟':'Delete this browser’s demo data?'))return;
    setBusy(true); setError(''); try {const response=await fetch('/preview-guest/session',{method:'DELETE',credentials:'same-origin',cache:'no-store'}); if(!response.ok)throw Error('reset'); window.location.reload();}
    catch {setError(ar?'تعذر مسح بيانات التجربة. حاول مجدداً.':'Could not delete demo data. Try again.');setBusy(false);}
  };
  const stores=snapshot?.workspace.stores || []; const selected=stores.find(s=>s.id===storeId); const productCount=stores.reduce((n,s)=>n+s.products.length,0); const orderCount=stores.reduce((n,s)=>n+(s.orders?.length||0),0);
  const statusText:Record<Order['status'],[string,string]>={new:['جديد','New'],processing:['قيد التجهيز','Processing'],completed:['مكتمل تجريبياً','Demo completed'],cancelled:['ملغي','Cancelled']};
  const title=titles[section] || [ar?'أقسام أخرى':'Other sections', 'Other sections'];
  return <section className="mx-auto max-w-5xl" dir={ar?'rtl':'ltr'}>
    <div className="rounded-xl border border-[#e5c995] bg-[#fbf5e8] p-4 text-sm font-bold leading-6 text-[#624815]" role="status">
      {ar?'بيئة تجريبية دون تسجيل دخول. استخدم بيانات وهمية فقط؛ تحفظ البيانات لمدة 7 أيام على هذا المتصفح، وقد تُحذف. لا يوجد دفع حقيقي أو متجر منشور.':'Guest test environment. Use sample data only; data lasts 7 days on this browser and may be deleted. No real payment or published store.'}
    </div>
    <div className="mt-6 rounded-xl border border-slate-200 bg-white p-5 text-slate-900 dark:border-cyan-950 dark:bg-[#082030] dark:text-slate-100 md:p-8">
      <p className="text-sm font-bold text-teal-700 dark:text-teal-300">{ar?'مساحة قبس التجريبية':'QABS sandbox'}</p>
      <h1 className="mt-2 text-2xl font-black">{ar?title[0]:title[1]}</h1>
      {error && <p role="alert" className="mt-4 rounded-lg border border-red-300 bg-red-50 p-3 text-sm text-red-900">{error}</p>}
      {!snapshot && !error && <p className="mt-5">{ar?'جارٍ فتح مساحة التجربة':'Opening the test workspace'}</p>}
      {snapshot && (section==='overview' || section==='stores') && <div className="mt-6 space-y-5">
        <div className="grid gap-3 sm:grid-cols-3"><div className="rounded-lg bg-[#f5f7f5] p-4 text-[#17283f]"><span className="text-sm">{ar?'المتاجر التجريبية':'Demo stores'}</span><p className="mt-1 text-2xl font-bold">{stores.length}</p></div><div className="rounded-lg bg-[#f5f7f5] p-4 text-[#17283f]"><span className="text-sm">{ar?'المنتجات التجريبية':'Demo products'}</span><p className="mt-1 text-2xl font-bold">{productCount}</p></div><div className="rounded-lg bg-[#f5f7f5] p-4 text-[#17283f]"><span className="text-sm">{ar?'الطلبات التجريبية':'Demo orders'}</span><p className="mt-1 text-2xl font-bold">{orderCount}</p></div></div>
        {stores.length===0?<p>{ar?'لا توجد متاجر تجريبية بعد.':'No demo stores yet.'}</p>:<ul className="space-y-3">{stores.map(s=><li key={s.id} className="rounded-lg border border-slate-200 p-4"><strong>{s.name}</strong><p className="mt-1 text-sm">{s.country} · {s.currency} · {s.products.length} {ar?'منتج':'products'}</p>{s.setupDraft && <details className="mt-3 rounded-lg bg-[#f5f7f5] p-3 text-[#17283f]"><summary className="cursor-pointer font-bold">{ar?'مواصفات المسودة':'Draft specifications'}</summary><dl className="mt-3 space-y-2 text-sm"><div><dt className="font-bold">{ar?'نوع المشروع':'Project type'}</dt><dd>{s.setupDraft.kind || '—'}</dd></div><div><dt className="font-bold">{ar?'المنتجات والمصادر':'Products and sources'}</dt><dd>{[...s.setupDraft.products,...s.setupDraft.sources].join('، ') || '—'}</dd></div><div><dt className="font-bold">{ar?'التصميم والنطاق':'Design and domain'}</dt><dd>{[s.setupDraft.design,s.setupDraft.domain].filter(Boolean).join('، ') || '—'}</dd></div><div><dt className="font-bold">{ar?'الدفع والشحن المقترحان':'Proposed payment and shipping'}</dt><dd>{[...s.setupDraft.payment,...s.setupDraft.shipping].join('، ') || '—'}</dd></div>{s.setupDraft.description && <div><dt className="font-bold">{ar?'نبذة المشروع':'Project description'}</dt><dd>{s.setupDraft.description}</dd></div>}{s.setupDraft.designNotes && <div><dt className="font-bold">{ar?'أفكار التصميم':'Design notes'}</dt><dd>{s.setupDraft.designNotes}</dd></div>}</dl><p className="mt-3">{ar?'هذه تفضيلات فقط وليست خدمات مفعّلة.':'These are preferences only, not activated services.'}</p></details>}<SetupProgress store={s} ar={ar} selectStore={()=>setStoreId(s.id)} /><a className="mt-3 inline-block font-bold text-teal-700 underline dark:text-teal-300" href="#/workspace/products" onClick={()=>setStoreId(s.id)}>{ar?'إدارة المنتجات':'Manage products'}</a><button type="button" disabled={busy} className="mx-5 min-h-11 text-sm font-bold text-red-700 underline dark:text-red-300" onClick={()=>removeStore(s.id)}>{ar?'حذف المتجر':'Delete store'}</button></li>)}</ul>}
        <a href="#/workspace/create-store" className="inline-flex min-h-11 items-center rounded-lg bg-[#004457] px-5 py-2 font-bold text-white">{ar?'إنشاء متجر تجريبي':'Create demo store'}</a>
      </div>}
      {snapshot && section==='setup' && <div className="mt-6 space-y-5">
        {!stores.length ? <div className="rounded-lg border border-slate-200 p-5"><p>{ar?'أنشئ متجراً تجريبياً أولاً لمتابعة خطوات تجهيزه.':'Create a demo store first to track its setup.'}</p><a href="#/workspace/create-store" className="mt-4 inline-flex min-h-11 items-center rounded-lg bg-[#004457] px-5 py-2 font-bold text-white">{ar?'إنشاء متجر تجريبي':'Create demo store'}</a></div> : <>
          <label className="block max-w-xl font-bold">{ar?'المتجر التجريبي':'Demo store'}<select className={input+' mt-2'} value={storeId} onChange={e=>setStoreId(e.target.value)}>{stores.map(s=><option key={s.id} value={s.id}>{s.name}</option>)}</select></label>
          {selected && <><div className="rounded-lg border border-slate-200 p-4"><strong>{selected.name}</strong><p className="mt-1 text-sm">{selected.country} · {selected.currency}</p></div><SetupProgress store={selected} ar={ar} selectStore={()=>setStoreId(selected.id)} /><p className="text-sm leading-6">{ar?'الدفع والشحن الفعلي ونشر المتجر ليست جزءاً من خطوات التجربة هذه.':'Real payments, shipping and store publication are not part of this demo setup.'}</p></>}
        </>}
      </div>}
      {snapshot && section==='import' && <div className="mt-6 space-y-5">
        {!draft?<p>{ar?'لا توجد مسودة مستلمة. افتح هذا القسم من نموذج المعاينة.':'No draft received. Open this page from the preview form.'}</p>:<form onSubmit={importDraft} className="max-w-xl space-y-4">
          <p className="leading-7">{ar?'راجع هذه المواصفات الوهمية قبل حفظها. لا يتم شراء أي خدمة أو تفعيل أي تكامل أو دفع.':'Review this sample setup before saving. No service, integration, or payment is activated.'}</p>
          <p><strong>{ar?'اسم المتجر':'Store name'}:</strong> {draft.name}</p>
          <p><strong>{ar?'نوع المشروع':'Project type'}:</strong> {draft.kind || (ar?'لم يحدد':'Not selected')}</p>
          {draft.description && <p><strong>{ar?'نبذة المشروع':'Project description'}:</strong> {draft.description}</p>}
          {draft.designNotes && <p><strong>{ar?'أفكار التصميم':'Design notes'}:</strong> {draft.designNotes}</p>}
          <p><strong>{ar?'المنتجات والمصادر':'Products and sources'}:</strong> {[...draft.products,...draft.sources].join('، ') || (ar?'لم تحدد':'Not selected')}</p>
          <p><strong>{ar?'التصميم والنطاق':'Design and domain'}:</strong> {[draft.design,draft.domain].filter(Boolean).join('، ') || (ar?'لم يحددا':'Not selected')}</p>
          <p><strong>{ar?'الدفع والشحن المقترحان':'Proposed payment and shipping'}:</strong> {[...draft.payment,...draft.shipping].join('، ') || (ar?'لم يحددا':'Not selected')}</p>
          <label className="block font-bold">{ar?'الدولة':'Country'}<input className={input+' mt-2'} value={importCountry} onChange={e=>setImportCountry(e.target.value)} maxLength={80} required /></label>
          <label className="block font-bold">{ar?'العملة':'Currency'}<select className={input+' mt-2'} value={importCurrency} onChange={e=>setImportCurrency(e.target.value)} required><option value="">{ar?'اختر العملة':'Choose currency'}</option>{['YER','SAR','USD','AED'].map(x=><option key={x}>{x}</option>)}</select></label>
          {stores.length>=3 && <p>{ar?'الحد الأقصى ثلاثة متاجر للتجربة.':'Maximum three demo stores.'}</p>}
          <button className={button} disabled={busy || stores.length>=3}>{ar?'حفظ مسودة المتجر التجريبية':'Save demo store draft'}</button>
        </form>}
      </div>}
      {snapshot && section==='create-store' && <form className="mt-6 max-w-xl space-y-4" onSubmit={create}>
        <label className="block font-bold">{ar?'اسم المتجر':'Store name'}<input className={input+' mt-2'} value={name} onChange={e=>setName(e.target.value)} maxLength={100} required /></label>
        <label className="block font-bold">{ar?'الدولة':'Country'}<input className={input+' mt-2'} value={country} onChange={e=>setCountry(e.target.value)} maxLength={80} required /></label>
        <label className="block font-bold">{ar?'العملة':'Currency'}<select className={input+' mt-2'} value={currency} onChange={e=>setCurrency(e.target.value)}>{['YER','SAR','USD','AED'].map(x=><option key={x}>{x}</option>)}</select></label>
        {stores.length>=3 && <p>{ar?'الحد الأقصى ثلاثة متاجر للتجربة.':'Maximum three demo stores.'}</p>}
        <button className={button} disabled={busy || stores.length>=3}>{ar?'حفظ المتجر التجريبي':'Save demo store'}</button>
      </form>}
      {snapshot && section==='categories' && <div className="mt-6 space-y-5">
        {!stores.length?<p>{ar?'أنشئ متجراً تجريبياً أولاً.':'Create a demo store first.'} <a className="font-bold underline" href="#/workspace/create-store">{ar?'إنشاء متجر':'Create store'}</a></p>:<>
        <label className="block max-w-xl font-bold">{ar?'المتجر':'Store'}<select className={input+' mt-2'} value={storeId} onChange={e=>{setStoreId(e.target.value);setError('');setCategoryName('')}}>{stores.map(s=><option key={s.id} value={s.id}>{s.name}</option>)}</select></label>
        <p className="text-sm leading-6">{ar?'التصنيفات خاصة بهذا المتجر التجريبي. اختر تصنيف المنتج من قسم المنتجات.':'Categories belong to this demo store. Assign products in Products.'}</p>
        <form onSubmit={addCategory} className="max-w-xl space-y-3"><label className="block font-bold">{ar?'اسم التصنيف':'Category name'}<input className={input+' mt-2'} value={categoryName} onChange={e=>setCategoryName(e.target.value)} maxLength={60} required /></label><button className={button} disabled={busy || !selected || (selected.categories || []).length>=30}>{ar?'إضافة تصنيف':'Add category'}</button></form>
        {!(selected?.categories || []).length?<p>{ar?'لا توجد تصنيفات بعد.':'No categories yet.'}</p>:<ul className="space-y-3">{selected?.categories?.map(c=><li key={c.id} className="flex flex-wrap items-center justify-between gap-4 rounded-lg border border-slate-200 p-4"><span><strong>{c.name}</strong><span className="mx-3 text-sm">{selected.products.filter(p=>p.categoryId===c.id).length} {ar?'منتج':'products'}</span></span><button type="button" disabled={busy} className="min-h-11 font-bold text-red-700 underline dark:text-red-300" onClick={()=>removeCategory(c.id)}>{ar?'حذف التصنيف':'Delete category'}</button></li>)}</ul>}
        </>}
      </div>}
      {snapshot && section==='products' && <div className="mt-6 space-y-5">
        {!stores.length?<p>{ar?'أنشئ متجراً تجريبياً أولاً.':'Create a demo store first.'} <a className="font-bold underline" href="#/workspace/create-store">{ar?'إنشاء متجر':'Create store'}</a></p>:<>
        <label className="block max-w-xl font-bold">{ar?'المتجر':'Store'}<select className={input+' mt-2'} value={storeId} onChange={e=>setStoreId(e.target.value)}>{stores.map(s=><option key={s.id} value={s.id}>{s.name}</option>)}</select></label>
        <form className="grid max-w-2xl gap-3 sm:grid-cols-2" onSubmit={addProduct}>
          <label className="font-bold">{ar?'اسم المنتج':'Product name'}<input className={input+' mt-2'} value={productName} onChange={e=>setProductName(e.target.value)} maxLength={100} required /></label>
          <label className="font-bold">{ar?'السعر التجريبي':'Demo price'} ({selected?.currency})<input className={input+' mt-2'} value={price} onChange={e=>setPrice(e.target.value)} inputMode="decimal" pattern="[0-9]{1,7}([.][0-9]{1,2})?" required /></label>
          <label className="font-bold">{ar?'التصنيف':'Category'}<select key={storeId} name="categoryId" className={input+' mt-2'} defaultValue=""><option value="">{ar?'بدون تصنيف':'Uncategorized'}</option>{selected?.categories?.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select></label>
          <div><button className={button} disabled={busy || !selected || selected.products.length>=40}>{ar?'إضافة المنتج':'Add product'}</button></div>
        </form>
        {!selected?.products.length?<p>{ar?'لا توجد منتجات بعد.':'No products yet.'}</p>:<ul className="space-y-2">{selected.products.map(p=><li key={p.id} className="rounded-lg border border-slate-200 p-4"><div className="flex flex-wrap items-center justify-between gap-4"><span><strong>{p.name}</strong><span className="mx-3">{(p.priceMinor/100).toFixed(2)} {selected.currency}</span><span className="text-sm">{selected.categories?.find(c=>c.id===p.categoryId)?.name || (ar?'بدون تصنيف':'Uncategorized')}</span></span><button type="button" disabled={busy} className="min-h-11 font-bold text-red-700 underline dark:text-red-300" onClick={()=>removeProduct(p.id)}>{ar?'حذف':'Delete'}</button></div><details key={p.id+':'+p.name+':'+p.priceMinor} className="max-w-full"><summary className="min-h-11 cursor-pointer py-3 font-bold text-teal-800 underline dark:text-teal-300">{ar?'تعديل':'Edit'}</summary><form onSubmit={e=>editProduct(e,p.id)} className="mt-2 grid gap-3 rounded-lg bg-[#f5f7f5] p-4 text-[#17283f]"><label className="font-bold">{ar?'اسم المنتج':'Product name'}<input className={input+' mt-2'} name="name" defaultValue={p.name} maxLength={100} required /></label><label className="font-bold">{ar?'السعر التجريبي':'Demo price'} ({selected.currency})<input className={input+' mt-2'} name="price" defaultValue={(p.priceMinor/100).toFixed(2)} inputMode="decimal" pattern="[0-9]{1,7}([.][0-9]{1,2})?" required /></label><label className="font-bold">{ar?'التصنيف':'Category'}<select name="categoryId" defaultValue={p.categoryId || ''} className={input+' mt-2'}><option value="">{ar?'بدون تصنيف':'Uncategorized'}</option>{selected.categories?.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select></label><button className={button} disabled={busy}>{ar?'حفظ التعديل':'Save changes'}</button><p className="text-sm">{ar?'الطلبات السابقة تحتفظ باسم المنتج وسعره وقت إنشائها.':'Previous orders keep their original product name and price.'}</p></form></details></li>)}</ul>}
        </>}
      </div>}
      {snapshot && section==='templates' && <div className="mt-6 space-y-5">
        {stores.length>0 && <label className="block max-w-xl font-bold">{ar?'المتجر التجريبي':'Demo store'}<select className={input+' mt-2'} value={storeId} onChange={e=>setStoreId(e.target.value)}>{stores.map(s=><option key={s.id} value={s.id}>{s.name}</option>)}</select></label>}
        <PreviewQabsTemplates key={selected?.id || 'no-store'} ar={ar} storeName={selected?.name} currency={selected?.currency} products={selected?.products} savedId={selected?.templateId} busy={busy} onSave={saveTemplate} />
        {selected?.templateId && <a href="#/workspace/storefront" className="inline-flex min-h-11 items-center rounded-lg border border-teal-700 px-5 py-2 font-bold text-teal-800 underline dark:text-teal-300">{ar?'فتح واجهة المتجر التجريبية':'Open demo storefront'}</a>}
      </div>}
      {snapshot && section==='storefront' && <div className="mt-6 space-y-5">
        <p className="leading-7">{ar?'عرض خاص ببيانات هذا المتصفح. السلة والطلبات للتجربة فقط؛ لا يوجد متجر عام أو دفع حقيقي.':'Private browser demo. Cart and orders are simulations only; no public store or real payment.'}</p>
        {!stores.length?<p>{ar?'أنشئ متجراً تجريبياً أولاً.':'Create a demo store first.'} <a className="font-bold underline" href="#/workspace/create-store">{ar?'إنشاء متجر':'Create store'}</a></p>:<>
          <label className="block max-w-xl font-bold">{ar?'المتجر التجريبي':'Demo store'}<select className={input+' mt-2'} value={storeId} onChange={e=>setStoreId(e.target.value)}>{stores.map(s=><option key={s.id} value={s.id}>{s.name}</option>)}</select></label>
          {selected && <PreviewStorefront key={selected.id} ar={ar} name={selected.name} currency={selected.currency} templateId={selected.templateId} products={selected.products} busy={busy} onCheckout={checkoutDemoCart} />}
        </>}
      </div>}
      {snapshot && section==='shipping' && <div className="mt-6 space-y-5">
        {!stores.length?<p>{ar?'أنشئ متجراً تجريبياً أولاً.':'Create a demo store first.'} <a className="font-bold underline" href="#/workspace/create-store">{ar?'إنشاء متجر':'Create store'}</a></p>:<>
          <label className="block max-w-xl font-bold">{ar?'المتجر':'Store'}<select className={input+' mt-2'} value={storeId} onChange={e=>setStoreId(e.target.value)}>{stores.map(s=><option key={s.id} value={s.id}>{s.name}</option>)}</select></label>
          {selected && <PreviewShippingCalculator key={selected.id} storeId={selected.id} currency={selected.currency} ar={ar} />}
        </>}
      </div>}
      {snapshot && ['inventory','orders'].includes(section) && <div className="mt-6 space-y-5">
        {!stores.length?<p>{ar?'أنشئ متجراً تجريبياً أولاً.':'Create a demo store first.'} <a className="font-bold underline" href="#/workspace/create-store">{ar?'إنشاء متجر':'Create store'}</a></p>:<>
          <label className="block max-w-xl font-bold">{ar?'المتجر':'Store'}<select className={input+' mt-2'} value={storeId} onChange={e=>{setStoreId(e.target.value);setProductId('');}}>{stores.map(s=><option key={s.id} value={s.id}>{s.name}</option>)}</select></label>
          {section==='inventory' && <div className="space-y-3"><p className="text-sm leading-6">{ar?'حدد الكمية المتاحة لكل منتج. تُخصم كمية الطلب التجريبي وتعود عند إلغائه.':'Set available stock. Demo orders deduct stock and cancellation restores it.'}</p>
            {!selected?.products.length?<p>{ar?'أضف منتجاً أولاً من قسم المنتجات.':'Add a product first.'}</p>:selected.products.map(p=><form key={p.id} onSubmit={e=>updateStock(e,p.id)} className="flex flex-wrap items-end gap-3 rounded-lg border border-slate-200 p-4"><div className="min-w-36 flex-1"><strong>{p.name}</strong><p className="text-sm">{ar?'المتاح':'Available'}: {p.quantity||0}</p></div><label className="font-bold">{ar?'الكمية الجديدة':'New quantity'}<input key={p.quantity||0} className={input+' mt-1 w-28'} name="quantity" type="number" min="0" max="99999" step="1" defaultValue={p.quantity||0} required /></label><button className={button} disabled={busy}>{ar?'حفظ':'Save'}</button></form>)}
          </div>}
          {section==='orders' && <div className="space-y-5"><p className="text-sm leading-6">{ar?'هذه طلبات وهمية لا تمثل شراءً أو دفعاً أو شحناً حقيقياً.':'These sample orders do not represent real purchases, payments, or shipments.'}</p>
            {!selected?.products.length?<p>{ar?'أضف منتجاً وحدد مخزونه أولاً.':'Add a product and set its stock first.'}</p>:<form onSubmit={addOrder} className="grid max-w-2xl gap-3 rounded-lg bg-[#f5f7f5] p-4 text-[#17283f] sm:grid-cols-2"><label className="font-bold">{ar?'المنتج':'Product'}<select className={input+' mt-2'} value={productId && selected.products.some(p=>p.id===productId)?productId:selected.products[0].id} onChange={e=>setProductId(e.target.value)}>{selected.products.map(p=><option key={p.id} value={p.id}>{p.name} · {p.quantity||0} {ar?'متاح':'available'}</option>)}</select></label><label className="font-bold">{ar?'الكمية':'Quantity'}<input className={input+' mt-2'} type="number" min="1" max="99999" step="1" value={orderQuantity} onChange={e=>setOrderQuantity(e.target.value)} required /></label><div><button className={button} disabled={busy}>{ar?'إنشاء طلب تجريبي':'Create demo order'}</button></div></form>}
            {!selected?.orders?.length?<p>{ar?'لا توجد طلبات تجريبية.':'No demo orders.'}</p>:<ul className="space-y-3">{[...selected.orders].reverse().map(o=><li key={o.id} className="rounded-lg border border-slate-200 p-4"><div className="flex flex-wrap justify-between gap-2"><strong>{o.productName} × {o.quantity}</strong><span className="rounded-md bg-[#e8f1ec] px-2 py-1 text-sm font-bold text-[#285a3b]">{ar?statusText[o.status][0]:statusText[o.status][1]}</span></div><p className="mt-2 text-sm">{ar?'القيمة التجريبية':'Demo total'}: {((o.unitPriceMinor*o.quantity)/100).toFixed(2)} {selected.currency}</p><div className="mt-3 flex flex-wrap gap-3">{o.status==='new' && <button type="button" disabled={busy} className={button} onClick={()=>changeOrder(o.id,'processing')}>{ar?'بدء التجهيز':'Start processing'}</button>}{o.status==='processing' && <button type="button" disabled={busy} className={button} onClick={()=>changeOrder(o.id,'completed')}>{ar?'إكمال تجريبي':'Mark demo complete'}</button>}{['new','processing'].includes(o.status) && <button type="button" disabled={busy} className="min-h-11 font-bold text-red-700 underline dark:text-red-300" onClick={()=>changeOrder(o.id,'cancelled')}>{ar?'إلغاء الطلب':'Cancel order'}</button>}</div></li>)}</ul>}
          </div>}
        </>}
      </div>}
      {snapshot && !['overview','stores','create-store','products','inventory','orders','import','shipping','templates','storefront','setup','categories'].includes(section) && <p className="mt-5 leading-7">{ar?'هذا القسم لم يُفعّل بعد في التجربة. ابدأ بإنشاء متجر وإضافة منتجات تجريبية.':'This section is not active yet. Start by creating a demo store and adding sample products.'}</p>}
      {snapshot && <button type="button" disabled={busy} className="mt-8 min-h-11 text-sm font-bold text-red-700 underline dark:text-red-300" onClick={reset}>{ar?'مسح بيانات التجربة':'Delete demo data'}</button>}
      <p className="mt-4 text-sm"><a className="font-bold text-teal-700 underline dark:text-teal-300" href={intro}>{ar?'فتح صفحة مواصفات المتجر':'Open store introduction'}</a></p>
    </div>
  </section>;
};
