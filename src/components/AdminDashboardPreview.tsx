import React, { useMemo, useState } from 'react';
import { Activity, ArrowDownLeft, ArrowUpRight, Bell, Boxes, Building2, CheckCircle2, ChevronDown, CircleDollarSign, CreditCard, FileText, Globe2, LayoutDashboard, LifeBuoy, Package, Search, Settings, ShieldCheck, ShoppingBag, Users, WandSparkles } from 'lucide-react';

type Section = 'overview' | 'users' | 'stores' | 'orders' | 'billing' | 'crm' | 'formation' | 'integrations' | 'audit' | 'settings';

const nav: {id: Section; ar: string; en: string; icon: React.ElementType; group: string}[] = [
  {id:'overview',ar:'نظرة عامة',en:'Overview',icon:LayoutDashboard,group:'الرئيسية'},
  {id:'users',ar:'المستخدمون والصلاحيات',en:'Users & Roles',icon:Users,group:'الإدارة'},
  {id:'stores',ar:'المتاجر والكتالوج',en:'Stores & Catalog',icon:ShoppingBag,group:'التجارة'},
  {id:'orders',ar:'الطلبات والمخزون',en:'Orders & Inventory',icon:Boxes,group:'التجارة'},
  {id:'billing',ar:'الفوترة والاشتراكات',en:'Billing',icon:CreditCard,group:'المالية'},
  {id:'crm',ar:'العملاء والدعم',en:'CRM & Support',icon:LifeBuoy,group:'العملاء'},
  {id:'formation',ar:'تأسيس الشركات',en:'Company Formation',icon:Building2,group:'الخدمات'},
  {id:'integrations',ar:'التكاملات والذكاء الاصطناعي',en:'Integrations & AI',icon:WandSparkles,group:'المنظومة'},
  {id:'audit',ar:'سجل التدقيق',en:'Audit Log',icon:ShieldCheck,group:'الحوكمة'},
  {id:'settings',ar:'الإعدادات',en:'Settings',icon:Settings,group:'الحوكمة'}
];

const stats = [
  {label:'إجمالي المستخدمين',value:'2,840',delta:'+12.8%',icon:Users},
  {label:'المتاجر المسجلة',value:'684',delta:'+8.2%',icon:ShoppingBag},
  {label:'الطلبات هذا الشهر',value:'12,496',delta:'+18.4%',icon:Package},
  {label:'إيرادات تجريبية',value:'—',delta:'غير متصل',icon:CircleDollarSign}
];

const users = [
  ['أحمد السالم','ahmed@example.test','مالك متجر','نشط'],
  ['سارة محمد','sara@example.test','مدير مؤسسة','نشط'],
  ['خالد العتيبي','khaled@example.test','موظف دعم','معلّق'],
  ['نورة علي','noura@example.test','مراجع امتثال','نشط']
];
const stores = [
  ['متجر الندى','الرياض','نشط'],
  ['دار العطور','جدة','قيد المراجعة'],
  ['تقنيات المستقبل','دبي','مسودة'],
  ['بيت الأناقة','الدوحة','نشط']
];

export const AdminDashboardPreview: React.FC = () => {
  const [section,setSection] = useState<Section>('overview');
  const [language,setLanguage] = useState<'ar'|'en'>('ar');
  const [query,setQuery] = useState('');
  const isAr = language === 'ar';
  const active = nav.find(x=>x.id===section)!;
  const filteredUsers = useMemo(()=>users.filter(row=>row.join(' ').toLowerCase().includes(query.toLowerCase())),[query]);
  const filteredStores = useMemo(()=>stores.filter(row=>row.join(' ').toLowerCase().includes(query.toLowerCase())),[query]);
  const title = isAr ? active.ar : active.en;
  const group = nav.filter(x=>x.group===active.group);
  const placeholder = isAr ? 'ابحث في لوحة التحكم...' : 'Search dashboard...';

  return <div dir={isAr?'rtl':'ltr'} className="min-h-screen bg-[#F5F6F8] text-[#17243A]">
    <header className="sticky top-0 z-30 flex h-[68px] items-center justify-between border-b border-slate-200 bg-white/95 px-4 shadow-sm backdrop-blur md:px-7">
      <div className="flex items-center gap-3"><div className="grid h-10 w-10 place-items-center rounded-xl bg-[#10233D] text-[#D8B96E] font-black">Q</div><div><div className="font-black tracking-wide">QABS <span className="text-[#B8954E]">قبس</span></div><div className="text-[10px] text-slate-400">{isAr?'مركز الإدارة والتحكم':'ADMIN CONTROL CENTER'}</div></div></div>
      <div className="hidden w-full max-w-md items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 md:flex"><Search size={16} className="text-slate-400"/><input value={query} onChange={e=>setQuery(e.target.value)} placeholder={placeholder} className="w-full bg-transparent text-xs outline-none"/></div>
      <div className="flex items-center gap-2"><button onClick={()=>setLanguage(isAr?'en':'ar')} className="rounded-lg border border-slate-200 px-3 py-2 text-xs font-bold">{isAr?'EN':'عربي'}</button><button className="relative rounded-lg border border-slate-200 p-2 text-slate-500"><Bell size={17}/><i className="absolute right-1 top-1 h-2 w-2 rounded-full bg-amber-500"/></button><div className="hidden items-center gap-2 border-r border-slate-200 pr-3 sm:flex"><div className="grid h-8 w-8 place-items-center rounded-full bg-[#E9E1D0] text-xs font-black">QA</div><div className="text-right"><div className="text-xs font-bold">{isAr?'مدير قبس':'Qabs Admin'}</div><div className="text-[10px] text-slate-400">Preview workspace</div></div><ChevronDown size={14}/></div></div>
    </header>
    <div className="mx-auto grid max-w-[1600px] grid-cols-1 gap-5 p-4 md:p-6 lg:grid-cols-[245px_minmax(0,1fr)]">
      <aside className="rounded-2xl border border-slate-200 bg-white p-3 shadow-sm lg:sticky lg:top-[88px] lg:h-[calc(100vh-108px)] lg:overflow-y-auto">
        <div className="mb-3 rounded-xl bg-[#10233D] p-4 text-white"><div className="text-[10px] font-bold text-[#D8B96E]">{isAr?'مساحة العمل':'WORKSPACE'}</div><div className="mt-1 text-sm font-black">{isAr?'منصة قبس الرئيسية':'QABS Platform'}</div><div className="mt-2 inline-flex items-center gap-1 rounded-full bg-white/10 px-2 py-1 text-[9px] text-emerald-200"><span className="h-1.5 w-1.5 rounded-full bg-emerald-400"/>{isAr?'بيئة معاينة معزولة':'Isolated preview'}</div></div>
        {Array.from(new Set(nav.map(x=>x.group))).map(g=><div key={g}><div className="px-3 pb-1 pt-4 text-[10px] font-black text-[#B8954E]">{isAr?g:({الرئيسية:'HOME',الإدارة:'ADMINISTRATION',التجارة:'COMMERCE',المالية:'FINANCE',العملاء:'CUSTOMERS',الخدمات:'SERVICES',المنظومة:'PLATFORM',الحوكمة:'GOVERNANCE'} as Record<string,string>)[g]}</div>{nav.filter(x=>x.group===g).map(item=>{const Icon=item.icon;return <button key={item.id} onClick={()=>setSection(item.id)} className={`mb-1 flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-right text-xs font-bold transition ${section===item.id?'bg-[#10233D] text-white shadow':'text-slate-600 hover:bg-slate-50'}`}><Icon size={16} className={section===item.id?'text-[#D8B96E]':'text-slate-400'}/><span className="flex-1">{isAr?item.ar:item.en}</span>{item.id==='users'&&<span className="rounded-full bg-amber-100 px-1.5 py-0.5 text-[9px] text-amber-800">4</span>}</button>})}</div>)}
        <div className="mt-5 rounded-xl border border-amber-200 bg-amber-50 p-3 text-[10px] leading-5 text-amber-900"><b>{isAr?'تنبيه المعاينة':'Preview notice'}</b><br/>{isAr?'بيانات توضيحية فقط. لا توجد عمليات فعلية أو اتصال ببيانات العملاء.':'Illustrative data only. No live actions or customer data connection.'}</div>
      </aside>
      <main className="min-w-0 space-y-5">
        <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end"><div><div className="mb-1 text-[11px] font-bold text-slate-400">{isAr?'لوحة قبس / '+active.group:'QABS / '+active.group}</div><h1 className="text-2xl font-black tracking-tight">{title}</h1><p className="mt-1 text-xs text-slate-500">{isAr?'إدارة ومتابعة عمليات المنصة من مساحة موحدة.':'Manage and monitor platform operations from one workspace.'}</p></div><div className="flex items-center gap-2"><span className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-[10px] font-bold text-amber-800">{isAr?'وضع العرض التجريبي':'DEMO PREVIEW'}</span><button className="rounded-lg bg-[#D8B96E] px-3 py-2 text-[10px] font-black text-[#10233D]">{isAr?'تقرير تجريبي':'Sample report'}</button></div></div>
        {section==='overview'?<><div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">{stats.map(s=>{const Icon=s.icon;return <div key={s.label} className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm"><div className="flex items-center justify-between"><div className="grid h-9 w-9 place-items-center rounded-xl bg-[#F3EFE5] text-[#A88745]"><Icon size={18}/></div><span className={s.delta==='غير متصل'?'text-[10px] text-slate-400':'flex items-center gap-1 text-[10px] font-bold text-emerald-600'}>{s.delta!=='غير متصل'&&<ArrowUpRight size={13}/ >}{isAr?s.delta:s.delta==='غير متصل'?'Offline':s.delta}</span></div><div className="mt-4 text-2xl font-black tabular-nums">{s.value}</div><div className="mt-1 text-xs text-slate-500">{isAr?s.label:({'إجمالي المستخدمين':'Total users','المتاجر المسجلة':'Registered stores','الطلبات هذا الشهر':'Orders this month','إيرادات تجريبية':'Demo revenue'} as Record<string,string>)[s.label]}</div></div>})}</div><div className="grid gap-4 xl:grid-cols-[1.4fr_1fr]"><section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"><div className="flex items-center justify-between"><h2 className="font-black">{isAr?'نشاط المنصة':'Platform activity'}</h2><Activity size={18} className="text-[#B8954E]"/></div><div className="mt-6 flex h-44 items-end gap-3 border-b border-slate-100 px-2">{[34,52,43,70,58,82,64,92,75,100,81,88].map((h,i)=><div key={i} className="flex flex-1 flex-col items-center gap-2"><div style={{height:`${h}%`}} className="w-full rounded-t-md bg-gradient-to-t from-[#10233D] to-[#D8B96E] opacity-90"/><span className="text-[9px] text-slate-400">{i+1}</span></div>)}</div><div className="mt-3 text-[10px] text-slate-400">{isAr?'مؤشر توضيحي غير مرتبط ببيانات حية':'Illustrative metric, not connected to live data'}</div></section><section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"><h2 className="font-black">{isAr?'حالة الخدمات':'Service status'}</h2>{[['المصادقة','تحتاج تحقق'],['المتاجر','معاينة'],['الفوترة','غير متصل'],['التكاملات','قيد المراجعة']].map(([a,b])=><div key={a} className="flex items-center justify-between border-b border-slate-100 py-3 text-xs"><span className="text-slate-600">{isAr?a:({'المصادقة':'Authentication','المتاجر':'Stores','الفوترة':'Billing','التكاملات':'Integrations'} as Record<string,string>)[a]}</span><span className="rounded-full bg-slate-100 px-2 py-1 text-[9px] text-slate-500">{isAr?b:({'تحتاج تحقق':'Needs verification','معاينة':'Preview','غير متصل':'Disconnected','قيد المراجعة':'Under review'} as Record<string,string>)[b]}</span></div>)}</section></div></>:null}
        {section==='users'?<section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"><div className="mb-4 flex items-center justify-between"><h2 className="font-black">{isAr?'دليل المستخدمين':'User directory'}</h2><span className="text-[10px] text-slate-400">{filteredUsers.length} {isAr?'نتائج':'results'}</span></div><div className="overflow-x-auto"><table className="w-full min-w-[560px] text-right text-xs"><thead className="bg-slate-50 text-slate-500"><tr>{(isAr?['الاسم','البريد','الدور','الحالة']:['Name','Email','Role','Status']).map(x=><th key={x} className="p-3">{x}</th>)}</tr></thead><tbody>{filteredUsers.map(row=><tr key={row[1]} className="border-b border-slate-100"><td className="p-3 font-bold">{row[0]}</td><td className="p-3 text-slate-500">{row[1]}</td><td className="p-3">{row[2]}</td><td className="p-3"><span className="rounded-full bg-emerald-50 px-2 py-1 text-[10px] text-emerald-700">{row[3]}</span></td></tr>)}</tbody></table></div><p className="mt-4 text-[10px] text-amber-700">{isAr?'المستخدمون هنا بيانات اصطناعية وليست حسابات قبس.':'Synthetic users only; these are not QABS accounts.'}</p></section>:null}
        {section==='stores'||section==='orders'?<section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"><h2 className="mb-4 font-black">{isAr?(section==='stores'?'المتاجر':'نظرة الطلبات'):section==='stores'?'Stores':'Orders overview'}</h2><div className="overflow-x-auto"><table className="w-full min-w-[500px] text-right text-xs"><thead className="bg-slate-50 text-slate-500"><tr>{(isAr?['المتجر','المدينة','الحالة']:['Store','City','Status']).map(x=><th key={x} className="p-3">{x}</th>)}</tr></thead><tbody>{filteredStores.map(row=><tr key={row[0]} className="border-b border-slate-100"><td className="p-3 font-bold">{row[0]}</td><td className="p-3">{row[1]}</td><td className="p-3"><span className="rounded-full bg-amber-50 px-2 py-1 text-[10px] text-amber-800">{row[2]}</span></td></tr>)}</tbody></table></div><p className="mt-4 text-[10px] text-amber-700">{isAr?'بيانات متاجر افتراضية — لا تمثل متاجر فعلية.':'Sample store records, not real stores.'}</p></section>:null}
        {!['overview','users','stores','orders'].includes(section)?<section className="rounded-2xl border border-slate-200 bg-white p-8 shadow-sm"><div className="mb-4 grid h-12 w-12 place-items-center rounded-2xl bg-[#F3EFE5] text-[#A88745]"><active.icon size={23}/></div><h2 className="text-lg font-black">{title}</h2><p className="mt-2 max-w-2xl text-sm leading-7 text-slate-500">{isAr?'تم تجهيز مساحة هذه الوحدة ضمن هيكل اللوحة. سيتم ربطها بالخدمات الفعلية بعد مراجعة واجهات API والصلاحيات واختبارات العزل.':'This module shell is in place. Live services will only be connected after API, authorization, and isolation tests.'}</p><div className="mt-5 inline-flex items-center gap-2 rounded-full border border-amber-200 bg-amber-50 px-3 py-2 text-[10px] font-bold text-amber-800"><Activity size={13}/>{isAr?'غير مربوط بخدمات الإنتاج':'Not connected to production services'}</div></section>:null}
        <footer className="flex flex-col justify-between gap-2 border-t border-slate-200 py-4 text-[10px] text-slate-400 sm:flex-row"><span>© QABS — Admin Dashboard Preview</span><span>{isAr?'فرع تطوير معزول • لا تغييرات إنتاجية':'Isolated development branch • No production changes'}</span></footer>
      </main>
    </div>
  </div>;
};
