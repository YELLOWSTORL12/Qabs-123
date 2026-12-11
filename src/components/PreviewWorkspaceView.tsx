import React from 'react';
import { useApp } from '../context/AppContext.tsx';

const labels: Record<string, [string, string]> = {
  overview: ['الرئيسية', 'Overview'], stores: ['متاجري', 'My stores'], 'create-store': ['إنشاء متجر', 'Create store'],
  design: ['تصميم المتجر', 'Store design'], pages: ['الصفحات', 'Pages'], products: ['المنتجات', 'Products'],
  inventory: ['المخزون', 'Inventory'], orders: ['الطلبات', 'Orders'], customers: ['العملاء', 'Customers'],
  discounts: ['الخصومات', 'Discounts'], payments: ['الدفع', 'Payments'], shipping: ['الشحن', 'Shipping'],
  domains: ['النطاقات', 'Domains'], apps: ['التطبيقات', 'Apps'], analytics: ['التحليلات', 'Analytics'],
  wallet: ['المحفظة والأرصدة', 'Wallet'], notifications: ['الإشعارات', 'Notifications'], settings: ['الإعدادات', 'Settings'],
  formation: ['تأسيس الشركات', 'Company formation'], services: ['طلبات الخدمات', 'Service requests'], support: ['الدعم والتذاكر', 'Support']
};
const intro = 'https://qabs-stores-intro-preview-20261210.httpsstagingqabs1store.workers.dev/';

export const PreviewWorkspaceView: React.FC<{ section: string }> = ({ section }) => {
  const {language} = useApp();
  const ar = language === 'ar';
  const title = labels[section] || labels.overview;
  return <section className="max-w-5xl mx-auto p-6 md:p-10" dir={ar ? 'rtl' : 'ltr'}>
    <div className="rounded-2xl border border-amber-300 bg-amber-50 text-amber-950 p-4 text-sm font-bold" role="status">
      {ar ? 'معاينة للزائر دون تسجيل دخول. للعرض فقط؛ لا تُحفظ البيانات ولا يتم دفع أو إنشاء متجر فعلي.' : 'Guest preview without sign-in. Display only; no data is saved, no payment is taken, and no store is created.'}
    </div>
    <div className="mt-6 rounded-2xl border border-slate-200 bg-white dark:bg-[#082030] dark:border-cyan-950 p-6 md:p-8">
      <p className="text-xs font-bold text-teal-700 dark:text-teal-300">{ar ? 'معاينة لوحة قبس' : 'QABS dashboard preview'}</p>
      <h1 className="text-2xl font-black mt-2">{ar ? title[0] : title[1]}</h1>
      <p className="mt-3 text-sm leading-7">{ar ? 'يمكنك استعراض أقسام اللوحة واختيار مواصفات المتجر في صفحة المعاينة. البيانات والخدمات الفعلية تحتاج إلى الربط والاختبار قبل التشغيل.' : 'Explore the dashboard sections and choose store specifications on the preview page. Real data and services require integration and testing before launch.'}</p>
      <a href={intro} className="inline-flex mt-6 px-5 py-3 rounded-xl bg-[#004457] text-white text-sm font-bold">{ar ? 'فتح معاينة إنشاء المتجر' : 'Open store creation preview'}</a>
    </div>
  </section>;
};
