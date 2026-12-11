import React, { useEffect, useState } from 'react';
import { useApp } from '../context/AppContext.tsx';

type Product = {id:string; name:string; priceMinor:number};
type Store = {id:string; name:string; country:string; currency:string; products:Product[]};
type Workspace = {stores:Store[]};
type Snapshot = {workspace:Workspace; revision:number; expiresAt:number};
const intro = 'https://qabs-stores-intro-preview-20261210.httpsstagingqabs1store.workers.dev/';
const titles: Record<string,[string,string]> = {overview:['الرئيسية','Overview'],stores:['متاجري','My stores'],'create-store':['إنشاء متجر','Create store'],products:['المنتجات','Products'],inventory:['المخزون','Inventory'],orders:['الطلبات','Orders'],customers:['العملاء','Customers'],payments:['الدفع','Payments'],shipping:['الشحن','Shipping']};
const input='w-full min-h-11 rounded-lg border border-slate-300 bg-white px-3 py-2 text-slate-900';
const button='min-h-11 rounded-lg bg-[#004457] px-5 py-2 font-bold text-white disabled:opacity-50';

export const PreviewWorkspaceView: React.FC<{section:string}> = ({section}) => {
  const {language} = useApp(); const ar=language==='ar';
  const [snapshot,setSnapshot]=useState<Snapshot|null>(null); const [busy,setBusy]=useState(false);
  const [error,setError]=useState(''); const [name,setName]=useState(''); const [country,setCountry]=useState('اليمن');
  const [currency,setCurrency]=useState('YER'); const [storeId,setStoreId]=useState('');
  const [productName,setProductName]=useState(''); const [price,setPrice]=useState('');
  useEffect(()=>{ let live=true;
    fetch('/preview-guest/session',{method:'POST',credentials:'same-origin',cache:'no-store'}).then(async response=>{
      if(!response.ok) throw Error('session'); const data=await response.json();
      if(live){setSnapshot(data);setStoreId(data.workspace.stores[0]?.id || '');}
    }).catch(()=>{if(live)setError(ar?'تعذر فتح مساحة التجربة. أعد تحميل الصفحة.':'Could not open the preview workspace. Reload the page.');});
    return ()=>{live=false;};
  },[ar]);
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
    const item:Store={id:crypto.randomUUID(),name:name.trim(),country:country.trim(),currency,products:[]};
    if(await save({stores:[...snapshot.workspace.stores,item]})){setName('');setStoreId(item.id);window.location.hash='#/workspace/stores';}
  };
  const addProduct=async(e:React.FormEvent)=>{e.preventDefault(); if(!snapshot || !productName.trim() || !/^\d{1,7}(?:\.\d{1,2})?$/.test(price)) return;
    const minor=Math.round(Number(price)*100); if(minor>100000000) return;
    const current=snapshot.workspace.stores.find(s=>s.id===storeId); if(!current || current.products.length>=40)return;
    const next=snapshot.workspace.stores.map(s=>s.id===storeId?{...s,products:[...s.products,{id:crypto.randomUUID(),name:productName.trim(),priceMinor:minor}]}:s);
    if(await save({stores:next})){setProductName('');setPrice('');}
  };
  const removeProduct=async(id:string)=>{if(!snapshot || !window.confirm(ar?'حذف هذا المنتج التجريبي؟':'Delete this demo product?'))return;
    await save({stores:snapshot.workspace.stores.map(s=>s.id===storeId?{...s,products:s.products.filter(p=>p.id!==id)}:s)});
  };
  const reset=async()=>{if(!window.confirm(ar?'مسح بيانات التجربة من هذا المتصفح؟':'Delete this browser’s demo data?'))return;
    setBusy(true); setError(''); try {const response=await fetch('/preview-guest/session',{method:'DELETE',credentials:'same-origin',cache:'no-store'}); if(!response.ok)throw Error('reset'); window.location.reload();}
    catch {setError(ar?'تعذر مسح بيانات التجربة. حاول مجدداً.':'Could not delete demo data. Try again.');setBusy(false);}
  };
  const stores=snapshot?.workspace.stores || []; const selected=stores.find(s=>s.id===storeId); const productCount=stores.reduce((n,s)=>n+s.products.length,0);
  const title=titles[section] || [ar?'أقسام أخرى':'Other sections', 'Other sections'];
  return <section className="mx-auto max-w-5xl p-4 md:p-10" dir={ar?'rtl':'ltr'}>
    <div className="rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm font-bold leading-6 text-amber-950" role="status">
      {ar?'بيئة تجريبية دون تسجيل دخول. استخدم بيانات وهمية فقط؛ تحفظ البيانات لمدة 7 أيام على هذا المتصفح، وقد تُحذف. لا يوجد دفع حقيقي أو متجر منشور.':'Guest test environment. Use sample data only; data lasts 7 days on this browser and may be deleted. No real payment or published store.'}
    </div>
    <div className="mt-6 rounded-xl border border-slate-200 bg-white p-5 text-slate-900 dark:border-cyan-950 dark:bg-[#082030] dark:text-slate-100 md:p-8">
      <p className="text-sm font-bold text-teal-700 dark:text-teal-300">{ar?'مساحة قبس التجريبية':'QABS sandbox'}</p>
      <h1 className="mt-2 text-2xl font-black">{ar?title[0]:title[1]}</h1>
      {error && <p role="alert" className="mt-4 rounded-lg border border-red-300 bg-red-50 p-3 text-sm text-red-900">{error}</p>}
      {!snapshot && !error && <p className="mt-5">{ar?'جارٍ فتح مساحة التجربة':'Opening the test workspace'}</p>}
      {snapshot && (section==='overview' || section==='stores') && <div className="mt-6 space-y-5">
        <div className="grid gap-3 sm:grid-cols-2"><div className="rounded-lg border border-slate-200 p-4"><span className="text-sm">{ar?'المتاجر التجريبية':'Demo stores'}</span><p className="mt-1 text-2xl font-bold">{stores.length}</p></div><div className="rounded-lg border border-slate-200 p-4"><span className="text-sm">{ar?'المنتجات التجريبية':'Demo products'}</span><p className="mt-1 text-2xl font-bold">{productCount}</p></div></div>
        {stores.length===0?<p>{ar?'لا توجد متاجر تجريبية بعد.':'No demo stores yet.'}</p>:<ul className="space-y-3">{stores.map(s=><li key={s.id} className="rounded-lg border border-slate-200 p-4"><strong>{s.name}</strong><p className="mt-1 text-sm">{s.country} · {s.currency} · {s.products.length} {ar?'منتج':'products'}</p><a className="mt-3 inline-block font-bold text-teal-700 underline dark:text-teal-300" href="#/workspace/products" onClick={()=>setStoreId(s.id)}>{ar?'إدارة المنتجات':'Manage products'}</a></li>)}</ul>}
        <a href="#/workspace/create-store" className="inline-flex min-h-11 items-center rounded-lg bg-[#004457] px-5 py-2 font-bold text-white">{ar?'إنشاء متجر تجريبي':'Create demo store'}</a>
      </div>}
      {snapshot && section==='create-store' && <form className="mt-6 max-w-xl space-y-4" onSubmit={create}>
        <label className="block font-bold">{ar?'اسم المتجر':'Store name'}<input className={input+' mt-2'} value={name} onChange={e=>setName(e.target.value)} maxLength={100} required /></label>
        <label className="block font-bold">{ar?'الدولة':'Country'}<input className={input+' mt-2'} value={country} onChange={e=>setCountry(e.target.value)} maxLength={80} required /></label>
        <label className="block font-bold">{ar?'العملة':'Currency'}<select className={input+' mt-2'} value={currency} onChange={e=>setCurrency(e.target.value)}>{['YER','SAR','USD','AED'].map(x=><option key={x}>{x}</option>)}</select></label>
        {stores.length>=3 && <p>{ar?'الحد الأقصى ثلاثة متاجر للتجربة.':'Maximum three demo stores.'}</p>}
        <button className={button} disabled={busy || stores.length>=3}>{ar?'حفظ المتجر التجريبي':'Save demo store'}</button>
      </form>}
      {snapshot && section==='products' && <div className="mt-6 space-y-5">
        {!stores.length?<p>{ar?'أنشئ متجراً تجريبياً أولاً.':'Create a demo store first.'} <a className="font-bold underline" href="#/workspace/create-store">{ar?'إنشاء متجر':'Create store'}</a></p>:<>
        <label className="block max-w-xl font-bold">{ar?'المتجر':'Store'}<select className={input+' mt-2'} value={storeId} onChange={e=>setStoreId(e.target.value)}>{stores.map(s=><option key={s.id} value={s.id}>{s.name}</option>)}</select></label>
        <form className="grid max-w-2xl gap-3 sm:grid-cols-2" onSubmit={addProduct}>
          <label className="font-bold">{ar?'اسم المنتج':'Product name'}<input className={input+' mt-2'} value={productName} onChange={e=>setProductName(e.target.value)} maxLength={100} required /></label>
          <label className="font-bold">{ar?'السعر التجريبي':'Demo price'} ({selected?.currency})<input className={input+' mt-2'} value={price} onChange={e=>setPrice(e.target.value)} inputMode="decimal" pattern="[0-9]{1,7}([.][0-9]{1,2})?" required /></label>
          <div><button className={button} disabled={busy || !selected || selected.products.length>=40}>{ar?'إضافة المنتج':'Add product'}</button></div>
        </form>
        {!selected?.products.length?<p>{ar?'لا توجد منتجات بعد.':'No products yet.'}</p>:<ul className="space-y-2">{selected.products.map(p=><li key={p.id} className="flex flex-wrap items-center justify-between gap-4 rounded-lg border border-slate-200 p-4"><span><strong>{p.name}</strong><span className="mx-3">{(p.priceMinor/100).toFixed(2)} {selected.currency}</span></span><button type="button" disabled={busy} className="min-h-11 font-bold text-red-700 underline dark:text-red-300" onClick={()=>removeProduct(p.id)}>{ar?'حذف':'Delete'}</button></li>)}</ul>}
        </>}
      </div>}
      {snapshot && !['overview','stores','create-store','products'].includes(section) && <p className="mt-5 leading-7">{ar?'هذا القسم لم يُفعّل بعد في التجربة. ابدأ بإنشاء متجر وإضافة منتجات تجريبية.':'This section is not active yet. Start by creating a demo store and adding sample products.'}</p>}
      {snapshot && <button type="button" disabled={busy} className="mt-8 min-h-11 text-sm font-bold text-red-700 underline dark:text-red-300" onClick={reset}>{ar?'مسح بيانات التجربة':'Delete demo data'}</button>}
      <p className="mt-4 text-sm"><a className="font-bold text-teal-700 underline dark:text-teal-300" href={intro}>{ar?'فتح صفحة مواصفات المتجر':'Open store introduction'}</a></p>
    </div>
  </section>;
};
