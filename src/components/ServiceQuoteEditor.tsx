import React, { useState } from 'react';
import { createStudioApi } from '../services/studioApi.mjs';
import { parseQuoteAmount } from '../services/quoteAmount.mjs';

// Quote entry only. The backend enforces execution grants, revisions and allowed states.
export function ServiceQuoteEditor({isAr, requestId, revision, onSaved, onCancel}: {isAr:boolean; requestId:string; revision:number; onSaved:()=>void; onCancel:()=>void}) {
  const [api] = useState(() => createStudioApi());
  const [amount,setAmount] = useState(''); const [currency,setCurrency] = useState('USD');
  const [scope,setScope] = useState(''); const [fees,setFees] = useState(''); const [schedule,setSchedule] = useState('');
  const [confirm,setConfirm] = useState(false); const [busy,setBusy] = useState(false); const [error,setError] = useState('');
  const t = (ar:string,en:string) => isAr ? ar : en;
  const cents = parseQuoteAmount(amount);
  async function submit(event:React.FormEvent) {
    event.preventDefault(); if(busy || cents===null || !scope.trim() || !fees.trim() || !schedule.trim() || !confirm) return;
    setBusy(true);setError('');
    try { await api.issueServiceQuote(requestId,{revision,amount_cents:cents,currency,scope:scope.trim(),external_fees:fees.trim(),schedule:schedule.trim()}); onSaved(); }
    catch(err:any) { setError(err?.status===409 ? t('تغير الطلب. حدّث قائمة التنفيذ وافتح العرض من جديد.','The request changed. Refresh the queue and reopen the quote.') : t('تعذر حفظ العرض. تحقق من الصلاحية والبيانات.','Could not save the quote. Check permission and inputs.')); }
    finally { setBusy(false); }
  }
  return <form onSubmit={submit} className="mt-3 space-y-2 rounded border border-slate-300 p-3">
    <h4 className="font-semibold">{t('عرض سعر للمراجعة','Quote for review')}</h4>
    <p className="text-sm">{t('أدخل مبلغاً ونطاقاً معتمدين فقط، واذكر رسوم الجهات الخارجية منفصلة. لا يُحصّل هذا العرض أي مبلغ.','Enter only an authorized amount and scope; disclose external fees separately. This quote does not collect payment.')}</p>
    {error&&<p role="alert" className="text-red-700">{error}</p>}
    <fieldset disabled={busy} className="space-y-2">
      <label className="block text-sm">{t('أتعاب الخدمة','Service fee')}<input required inputMode="decimal" value={amount} onChange={e=>setAmount(e.target.value)} placeholder="0.00" className="mt-1 block w-full rounded border p-2" /></label>
      {amount && cents===null && <p className="text-sm text-red-700">{t('أدخل رقماً موجباً أو صفراً، بحد أقصى منزلتين عشريتين.','Enter a non-negative amount with at most two decimal places.')}</p>}
      <label className="block text-sm">{t('العملة','Currency')}<select value={currency} onChange={e=>setCurrency(e.target.value)} className="mt-1 block w-full rounded border p-2"><option>USD</option><option>SAR</option><option>AED</option></select></label>
      <label className="block text-sm">{t('نطاق العمل','Scope of work')}<textarea required maxLength={4000} value={scope} onChange={e=>setScope(e.target.value)} className="mt-1 block w-full rounded border p-2" /></label>
      <label className="block text-sm">{t('رسوم الجهات الخارجية','External fees')}<textarea required maxLength={2000} value={fees} onChange={e=>setFees(e.target.value)} className="mt-1 block w-full rounded border p-2" /></label>
      <label className="block text-sm">{t('المدة أو الجدول','Schedule')}<textarea required maxLength={1000} value={schedule} onChange={e=>setSchedule(e.target.value)} className="mt-1 block w-full rounded border p-2" /></label>
      <label className="flex gap-2 text-sm"><input type="checkbox" checked={confirm} onChange={e=>setConfirm(e.target.checked)} />{t('تحققت من صلاحية إصدار العرض وصحة بياناته.','I have verified authority to issue this quote and the accuracy of its details.')}</label>
      <div className="flex gap-2"><button disabled={cents===null || !confirm || !scope.trim() || !fees.trim() || !schedule.trim()} className="rounded bg-slate-900 px-3 py-2 text-white disabled:opacity-50">{t('إصدار العرض','Issue quote')}</button><button type="button" onClick={onCancel} className="rounded border px-3 py-2">{t('إلغاء','Cancel')}</button></div>
    </fieldset>
  </form>;
}
