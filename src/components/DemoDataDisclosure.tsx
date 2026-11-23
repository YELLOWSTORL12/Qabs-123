import React, { useState } from 'react';

// Demo data remains in the browser, but is not mounted in the customer portal
// unless the user deliberately opens it. No local data is changed or deleted.
export function DemoDataDisclosure({ isAr, children }: { isAr: boolean; children: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  return <section className="mx-auto my-5 max-w-6xl rounded-xl border border-amber-300 bg-amber-50 p-4 text-amber-950" aria-label={isAr ? 'بيانات تجريبية محلية' : 'Local demo data'}>
    <p className="text-sm font-semibold">{isAr
      ? 'البيانات أدناه تجريبية ومحفوظة في هذا المتصفح فقط، ولا تمثل المتاجر أو الطلبات الخادمية. إخفاؤها لا يحذفها.'
      : 'The data below is a local browser demo, not server stores or orders. Hiding it does not delete it.'}</p>
    <button type="button" aria-expanded={open} aria-controls="local-demo-portal" onClick={() => setOpen(value => !value)} className="mt-3 rounded-lg border border-amber-700 bg-white px-4 py-2 text-sm font-semibold">
      {open ? (isAr ? 'إخفاء البيانات التجريبية' : 'Hide demo data') : (isAr ? 'عرض البيانات التجريبية المحلية' : 'Show local demo data')}
    </button>
    <div id="local-demo-portal" className="mt-4" hidden={!open}>{open && children}</div>
  </section>;
}
