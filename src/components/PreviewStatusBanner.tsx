import React from 'react';
import { useApp } from '../context/AppContext.tsx';

/** Keep the preview limitation visible without displacing the customer-facing hero. */
export const PreviewStatusBanner: React.FC = () => {
  const { language } = useApp();
  const isAr = language === 'ar';
  return (
    <section aria-label={isAr ? 'حالة إصدار قبس' : 'QABS release status'} className="border-b border-[#D5B46B]/40 bg-[#14243E] text-white">
      <div className="mx-auto max-w-7xl px-4 py-3 sm:px-6 lg:px-8">
        <p className="text-sm leading-6">
          <strong className="text-[#F2D995]">{isAr ? 'نسخة معاينة: ' : 'Preview: '}</strong>
          {isAr
            ? 'بيانات المتاجر والمنتجات والطلبات تجريبية ومحفوظة في هذا المتصفح. تسجيل الدخول منفصل عنها؛ لم يكتمل الربط الخادمي الموحد للعملاء والبيانات. لا تُدخل بيانات عملاء حقيقية. الدفع محمي.'
            : 'Store, product and order data are demo records saved in this browser. Sign-in is separate; unified server integration for customers and records is incomplete. Do not enter real customer data. Payments are gated.'}
        </p>
      </div>
    </section>
  );
};
