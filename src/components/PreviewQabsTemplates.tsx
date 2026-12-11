import React, { useState } from 'react';
import { INITIAL_STORE_TEMPLATES } from '../data/mockData.ts';

type Product = { id:string; name:string; priceMinor:number };
type Props = { ar:boolean; storeName?:string; currency?:string; products?:Product[]; savedId?:string; busy:boolean; onSave:(id:string)=>void };

// Uses original QABS presets. Saving changes the isolated demo store only.
export const PreviewQabsTemplates:React.FC<Props> = ({ar,storeName,currency,products=[],savedId,busy,onSave}) => {
  const [selectedId,setSelectedId]=useState(savedId || INITIAL_STORE_TEMPLATES[0].id);
  const selected=INITIAL_STORE_TEMPLATES.find(t=>t.id===selectedId) || INITIAL_STORE_TEMPLATES[0];
  return <div className="space-y-6">
    <p className="max-w-2xl leading-7">{ar?'اختر أحد تصاميم قبس وعاينه ببيانات وهمية، ثم احفظ اختيارك في المتجر التجريبي. الحفظ لا ينشر المتجر.':'Preview a QABS design with sample data, then save your choice to the demo store. Saving does not publish a store.'}</p>
    <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.25fr)]">
      <div className="space-y-3" role="group" aria-label={ar?'قوالب قبس':'QABS templates'}>
        {INITIAL_STORE_TEMPLATES.map(t=><button key={t.id} type="button" aria-pressed={selectedId===t.id} onClick={()=>setSelectedId(t.id)} className={'flex min-h-20 w-full items-center gap-3 rounded-lg border-2 p-3 text-start transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700 '+(selectedId===t.id?'border-teal-700 bg-teal-50 text-slate-900':'border-slate-200 bg-white text-slate-900 hover:border-slate-400')}>
          <img src={t.previewImage} alt="" loading="lazy" className="h-16 w-16 shrink-0 rounded-md object-cover" />
          <span className="min-w-0 flex-1"><strong className="block text-sm leading-6">{ar?t.nameAr:t.nameEn}</strong><span className="block text-sm text-slate-600">{ar?t.categoryAr:t.categoryEn}</span></span>
          {selectedId===t.id && <span className="shrink-0 text-sm font-bold text-teal-800">{ar?'معاين':'Previewing'}</span>}
        </button>)}
        <button type="button" disabled={!storeName || busy || savedId===selectedId} onClick={()=>onSave(selectedId)} className="min-h-11 w-full rounded-lg bg-[#004457] px-4 py-3 font-bold text-white disabled:opacity-50">{ar?'حفظ القالب للمتجر التجريبي':'Save template for demo store'}</button>
        <p role="status" className="text-sm leading-6 text-slate-600 dark:text-slate-300">{!storeName?(ar?'أنشئ متجراً تجريبياً أولاً لحفظ الاختيار.':'Create a demo store first to save your choice.'):savedId===selectedId?(ar?'هذا القالب محفوظ لهذا المتجر التجريبي.':'This template is saved for this demo store.'):(ar?'المعاينة الحالية غير محفوظة بعد.':'The current preview is not saved yet.')}</p>
      </div>
      <section className="min-w-0 self-start overflow-hidden rounded-lg border border-slate-200 bg-white text-slate-900" aria-label={ar?'معاينة تصميم المتجر':'Store design preview'}>
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-50 px-4 py-3"><strong className="text-sm">{ar?'معاينة توضيحية':'Illustrative preview'}</strong><span className="text-xs font-bold text-slate-600">{ar?'غير منشور':'Not published'}</span></div>
        <div aria-live="polite" className="p-4 sm:p-6">
          <div className="flex items-center justify-between gap-3 border-b border-slate-200 pb-4"><strong className="break-words text-lg">{storeName || (ar?'متجرك التجريبي':'Your demo store')}</strong><span className="text-sm text-slate-600">{ar?'الرئيسية · المنتجات':'Home · Products'}</span></div>
          <div className="mt-5 grid items-center gap-4 sm:grid-cols-2"><div><p className="text-sm font-bold text-slate-600">{ar?selected.categoryAr:selected.categoryEn}</p><h2 className="mt-2 text-xl font-black leading-8">{ar?'تفاصيل تعبر عن متجرك':'A storefront that reflects your brand'}</h2><p className="mt-2 text-sm leading-6 text-slate-600">{ar?selected.descriptionAr:selected.descriptionEn}</p><div className="mt-4 h-1.5 w-16 rounded" style={{backgroundColor:selected.primaryColor}} aria-hidden="true" /></div><img src={selected.previewImage} alt={ar?'صورة توضيحية للقالب':'Illustrative template image'} className="h-40 w-full rounded-lg object-cover" /></div>
          <h3 className="mt-6 border-b border-slate-200 pb-2 font-bold">{ar?'منتجات المتجر التجريبية':'Demo store products'}</h3>
          {products.length?<ul className="mt-3 grid gap-2 sm:grid-cols-2">{products.slice(0,4).map(p=><li key={p.id} className="min-w-0 rounded-lg bg-slate-50 p-3"><strong className="block break-words text-sm">{p.name}</strong><span className="mt-1 block text-sm text-slate-600">{(p.priceMinor/100).toFixed(2)} {currency}</span></li>)}</ul>:<p className="mt-3 text-sm leading-6 text-slate-600">{ar?'أضف منتجات تجريبية لرؤيتها هنا.':'Add demo products to see them here.'}</p>}
        </div>
      </section>
    </div>
  </div>;
};
