import React from 'react';
import { CreditCard } from 'lucide-react';

export const BillingComingSoon: React.FC<{ isArabic: boolean }> = ({ isArabic }) => (
  <section aria-labelledby="billing-coming-soon-title" className="min-h-[60vh] bg-[#F7FAFA] px-4 py-16 dark:bg-[#03131D]">
    <div className="mx-auto max-w-xl rounded-3xl border border-amber-300/70 bg-white p-8 text-center shadow-xl dark:bg-[#082030] sm:p-10">
      <CreditCard aria-hidden="true" className="mx-auto mb-4 h-10 w-10 text-[#007F8B]" />
      <span className="inline-block rounded-full bg-amber-100 px-3 py-1 text-xs font-bold text-amber-900 dark:bg-amber-900/50 dark:text-amber-200">
        {isArabic ? 'قريبًا' : 'Coming soon'}
      </span>
      <h1 id="billing-coming-soon-title" className="mt-4 text-xl font-black text-[#004457] dark:text-white">
        {isArabic ? 'الاشتراكات والفوترة' : 'Subscriptions and billing'}
      </h1>
      <p className="mt-3 text-sm leading-7 text-slate-600 dark:text-slate-300">
        {isArabic
          ? 'نعمل على تجهيز الاشتراكات والفواتير والأرصدة والاسترداد. هذه الخدمات غير متاحة حاليًا، ولا يمكن إجراء دفع أو استرداد من هذه الصفحة.'
          : 'Subscriptions, invoices, credits and refunds are being prepared. These services are not available yet, and no payment or refund can be made from this page.'}
      </p>
    </div>
  </section>
);
