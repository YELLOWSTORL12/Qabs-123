import React from 'react';
import { INITIAL_STORE_TEMPLATES } from '../data/mockData.ts';

type Product = { id:string; name:string; priceMinor:number; quantity?:number };
type Props = { ar:boolean; name:string; currency:string; templateId?:string; products:Product[] };
const palettes:Record<string,{paper:string;ink:string;panel:string;border:string;accent:string}> = {
  tpl_luxury_royal:{paper:'#17283f',ink:'#ffffff',panel:'#243a55',border:'#53647a',accent:'#e3c777'},
  tpl_aqua_modern:{paper:'#004457',ink:'#ffffff',panel:'#07596b',border:'#568c98',accent:'#9de5d7'},
  tpl_minimal_fashion:{paper:'#faf8f5',ink:'#252a2a',panel:'#ffffff',border:'#d8d6d1',accent:'#004457'},
  tpl_tech_dark:{paper:'#111d2a',ink:'#ffffff',panel:'#25364a',border:'#566579',accent:'#8be4d3'},
  tpl_specialty_cafe:{paper:'#f6f0e7',ink:'#34291f',panel:'#ffffff',border:'#d8c8b8',accent:'#75421f'},
};

// Private sandbox display only. No purchase, payment, public route or publishing.
export const PreviewStorefront:React.FC<Props> = ({ar,name,currency,templateId,products}) => {
  const template=INITIAL_STORE_TEMPLATES.find(t=>t.id===templateId);
  const p=templateId?palettes[templateId]:undefined;
  if(!template || !p)return <p className="leading-7">{ar?'احفظ قالباً لهذا المتجر أولاً.':'Save a template for this store first.'} <a href="#/workspace/templates" className="font-bold text-teal-700 underline dark:text-teal-300">{ar?'اختيار قالب':'Choose a template'}</a></p>;
  return <section aria-label={ar?'واجهة المتجر التجريبية':'Demo storefront'} className="overflow-hidden rounded-xl border" style={{backgroundColor:p.paper,color:p.ink,borderColor:p.border}}>
    <div className="flex flex-wrap items-center justify-between gap-4 border-b px-5 py-4 sm:px-8" style={{borderColor:p.border}}>
      <strong className="break-words text-lg">{name}</strong><span className="text-sm">{ar?'الرئيسية · المنتجات':'Home · Products'}</span>
    </div>
    <div className="grid items-center gap-6 p-5 sm:p-8 md:grid-cols-2">
      <div className="max-w-xl"><p className="text-sm font-bold" style={{color:p.accent}}>{ar?template.categoryAr:template.categoryEn}</p><h2 className="mt-3 break-words text-3xl font-black leading-tight sm:text-4xl">{name}</h2><p className="mt-4 max-w-prose leading-7">{ar?template.descriptionAr:template.descriptionEn}</p><span className="mt-5 inline-block border px-3 py-2 text-sm font-bold" style={{borderColor:p.border}}>{ar?'معاينة تجريبية غير منشورة':'Unpublished demo preview'}</span></div>
      <img className="h-56 w-full rounded-lg object-cover sm:h-64" src={template.previewImage} alt={ar?'صورة توضيحية لتصميم القالب':'Illustrative template image'} />
    </div>
    <div className="border-t px-5 py-6 sm:px-8" style={{borderColor:p.border}}>
      <h3 className="text-xl font-bold">{ar?'المنتجات التجريبية':'Demo products'}</h3>
      {products.length===0?<p className="mt-3 leading-7">{ar?'لا توجد منتجات تجريبية بعد. أضف منتجات من لوحة التحكم لتظهر هنا.':'No demo products yet. Add products in the dashboard to show them here.'}</p>:<ul className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{products.map(item=><li key={item.id} className="min-w-0 rounded-lg border p-4" style={{backgroundColor:p.panel,borderColor:p.border}}><strong className="block break-words leading-6">{item.name}</strong><p className="mt-2 text-sm font-bold">{(item.priceMinor/100).toFixed(2)} {currency}</p><p className="mt-1 text-sm">{ar?'الكمية التجريبية':'Demo quantity'}: {item.quantity||0}</p></li>)}</ul>}
    </div>
  </section>;
};
