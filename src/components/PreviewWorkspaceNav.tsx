import React from 'react';
import {LayoutDashboard,Store,ShoppingBag,Package,ClipboardList,Truck,Palette,ListChecks,Tags} from 'lucide-react';
import {useApp} from '../context/AppContext.tsx';
const items=[
  {slug:'overview',ar:'الرئيسية',en:'Overview',icon:LayoutDashboard},
  {slug:'stores',ar:'متاجري',en:'My stores',icon:Store},
  {slug:'setup',ar:'تجهيز المتجر',en:'Store setup',icon:ListChecks},
  {slug:'templates',ar:'القوالب',en:'Templates',icon:Palette},
  {slug:'products',ar:'المنتجات',en:'Products',icon:ShoppingBag},
  {slug:'categories',ar:'التصنيفات',en:'Categories',icon:Tags},
  {slug:'inventory',ar:'المخزون',en:'Inventory',icon:Package},
  {slug:'orders',ar:'الطلبات التجريبية',en:'Demo orders',icon:ClipboardList},
  {slug:'shipping',ar:'حاسبة الشحن',en:'Shipping calculator',icon:Truck},
];
export const PreviewWorkspaceNav:React.FC<{section:string}> = ({section}) => {
  const {language}=useApp();const ar=language==='ar';
  return <nav aria-label={ar?'أقسام لوحة المتاجر':'Store dashboard sections'} className="min-w-0 rounded-xl border border-[#E6E5E3] bg-white p-3 text-[#17283f] dark:border-slate-700 dark:bg-[#10212b] dark:text-white">
    <div className="hidden px-3 py-3 text-xs font-bold text-[#746039] md:block">{ar?'إدارة المتجر':'MANAGE STORE'}</div>
    <div className="flex gap-2 overflow-x-auto md:flex-col">{items.map(item=>{const Icon=item.icon;const active=section===item.slug || (item.slug==='stores' && section==='create-store');return <a key={item.slug} href={'#/workspace/'+item.slug} aria-current={active?'page':undefined} className={'flex min-h-11 shrink-0 items-center gap-3 rounded-lg px-3 py-2 text-sm font-bold transition-colors '+(active?'bg-[#17283f] text-white':'text-[#34475b] hover:bg-[#f4f4ef] dark:text-slate-100 dark:hover:bg-slate-800')}><Icon size={18} aria-hidden="true"/><span>{ar?item.ar:item.en}</span></a>})}</div>
  </nav>;
};
