import React, { useState } from 'react';
import { createStudioApi } from '../services/studioApi.mjs';
import { ServiceQuoteEditor } from './ServiceQuoteEditor.tsx';
import { ServiceDeliveryEditor } from './ServiceDeliveryEditor.tsx';
import { ServiceMessages } from './ServiceMessages.tsx';

const transitions: Record<string, string[]> = {
  under_review: ['needs_information', 'rejected'],
  needs_information: ['under_review', 'rejected'],
  approved: ['in_progress'],
  revision_requested: ['in_progress'],
};
const labels: Record<string, [string, string]> = {
  draft: ['مسودة', 'Draft'], under_review: ['قيد المراجعة', 'Under review'],
  needs_information: ['بانتظار معلومات', 'Needs information'], rejected: ['مرفوض', 'Rejected'],
  quoted: ['عرض سعر', 'Quoted'], approved: ['معتمد', 'Approved'],
  in_progress: ['قيد التنفيذ', 'In progress'], revision_requested: ['مراجعة مطلوبة', 'Revision requested'],
  delivered: ['تم التسليم', 'Delivered'], completed: ['مكتمل', 'Completed'],
};

type Item = { id: string; number: string; title: string; service: string; status: string; revision: number; can_execute: boolean };

// Access is decided by the service API's explicit workspace execution grants, never by UI roles.
export function ServiceExecutionQueue({ isAr }: { isAr: boolean }) {
  const [api] = useState(() => createStudioApi());
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<Item[]>([]);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [selected, setSelected] = useState('');
  const [quoting, setQuoting] = useState('');
  const [delivering, setDelivering] = useState('');
  const [messaging, setMessaging] = useState('');
  const [next, setNext] = useState('');
  const [reason, setReason] = useState('');
  const tr = (ar: string, en: string) => isAr ? ar : en;
  const label = (status: string) => labels[status]?.[isAr ? 0 : 1] || status;
  const resetForm = () => { setSelected(''); setQuoting(''); setDelivering(''); setMessaging(''); setNext(''); setReason(''); };

  async function load(target: number) {
    setLoading(true); setError('');
    try {
      const result = await api.listServiceExecution(target);
      setItems(Array.isArray(result?.requests) ? result.requests.filter((item: Item) => item.can_execute === true) : []);
      setHasMore(result?.hasMore === true); setPage(target); resetForm();
    } catch (err: any) {
      setItems([]); setHasMore(false); resetForm();
      setError(err?.status === 403
        ? tr('لا توجد صلاحية فريق تنفيذ لهذا الحساب.', 'This account has no execution-team permission.')
        : tr('تعذر تحميل قائمة التنفيذ. تأكد من الجلسة وحاول مجدداً.', 'Could not load the execution queue. Check your session and try again.'));
    } finally { setLoading(false); }
  }
  async function changeStatus() {
    const item = items.find(row => row.id === selected);
    if (!item || !transitions[item.status]?.includes(next) || !reason.trim() || reason.length > 2000) return;
    setBusy(true); setError(''); setSuccess('');
    try {
      await api.transitionServiceRequest(item.id, { revision: item.revision, status: next, reason: reason.trim() });
      setSuccess(tr('تم حفظ التحديث. لا يعني ذلك تنفيذ الخدمة أو إرسال إشعار.', 'Status saved. This does not mean the service was performed or a notification sent.'));
      await load(page);
    } catch (err: any) {
      setError(err?.status === 409
        ? tr('تغير الطلب أو لم يعد الانتقال مسموحاً. حدّث القائمة قبل المحاولة.', 'The request changed or the transition is no longer allowed. Refresh the list before retrying.')
        : tr('تعذر تحديث الطلب؛ تحقق من الصلاحية وأعد المحاولة.', 'Could not update the request. Check permission and retry.'));
    } finally { setBusy(false); }
  }
  return <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm" dir={isAr ? 'rtl' : 'ltr'}>
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div><h2 className="text-lg font-bold text-slate-900">{tr('طلبات فريق التنفيذ', 'Execution team requests')}</h2>
        <p className="text-sm text-slate-600">{tr('يظهر فقط ما يسمح به الخادم لهذا الحساب ومساحات العمل المخولة.', 'Only requests explicitly authorized by the server are shown.')}</p></div>
      <button type="button" className="rounded-lg border border-slate-400 px-4 py-2 text-sm" disabled={loading || busy} onClick={() => { if (open) { setOpen(false); setItems([]); setError(''); setSuccess(''); resetForm(); } else { setOpen(true); setSuccess(''); void load(1); } }}>{open ? tr('إغلاق', 'Close') : tr('فتح قائمة التنفيذ', 'Open execution queue')}</button>
    </div>
    {open && <div className="mt-4 space-y-4">
      {loading && <p role="status">{tr('جارٍ التحميل…', 'Loading…')}</p>}
      {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
      {success && <p role="status" className="text-sm text-green-700">{success}</p>}
      {!loading && !error && items.length === 0 && <p className="text-sm text-slate-600">{tr('لا توجد طلبات في هذه الصفحة.', 'No requests on this page.')}</p>}
      {items.map(item => <article key={item.id} className="rounded-lg border border-slate-200 p-4">
        <p className="font-semibold">{item.title}</p><p className="break-all text-xs text-slate-600">{item.number}</p>
        <p className="mt-1 text-sm">{tr('الحالة:', 'Status:')} {label(item.status)}</p>
        {(transitions[item.status]?.length > 0) && <button type="button" className="mt-2 rounded border border-slate-400 px-3 py-1 text-sm" disabled={busy || loading} onClick={() => { setSelected(item.id); setQuoting(''); setDelivering(''); setNext(''); setReason(''); setError(''); setSuccess(''); }}>{tr('تحديث الحالة', 'Update status')}</button>}
        {['under_review','needs_information','quoted'].includes(item.status) && <button type="button" className="mt-2 ms-2 rounded border border-slate-400 px-3 py-1 text-sm" disabled={busy || loading} onClick={() => { setSelected(''); setDelivering(''); setQuoting(item.id); setError(''); setSuccess(''); }}>{tr('إعداد عرض سعر', 'Prepare quote')}</button>}
        {quoting === item.id && <ServiceQuoteEditor isAr={isAr} requestId={item.id} revision={item.revision} onCancel={() => setQuoting('')} onSaved={() => { setQuoting(''); setSuccess(tr('أُصدر العرض للمراجعة؛ لم تُحصّل أي رسوم.', 'Quote issued for review; no payment was collected.')); void load(page); }} />}
        {item.status === 'in_progress' && <button type="button" disabled={busy || loading} onClick={() => { setSelected(''); setQuoting(''); setDelivering(item.id); setError(''); setSuccess(''); }} className="mt-2 ms-2 rounded border border-slate-400 px-3 py-1 text-sm">{tr('تجهيز التسليم','Prepare delivery')}</button>}
        {delivering === item.id && <ServiceDeliveryEditor isAr={isAr} requestId={item.id} revision={item.revision} onCancel={() => setDelivering('')} onSaved={() => {setDelivering('');setSuccess(tr('سُجل التسليم لمراجعة العميل؛ لم يُرسل إشعار تلقائياً.','Delivery recorded for customer review; no notification was automatically sent.'));void load(page);}} />}
        <button type="button" disabled={busy || loading} onClick={() => setMessaging(messaging === item.id ? '' : item.id)} className="mt-2 ms-2 rounded border border-slate-400 px-3 py-1 text-sm">{messaging === item.id ? tr('إغلاق المحادثة','Close conversation') : tr('المحادثة والملاحظات','Conversation and notes')}</button>
        {messaging === item.id && <ServiceMessages key={item.id} isAr={isAr} requestId={item.id} audience="staff" />}
        {selected === item.id && <div className="mt-3 space-y-2">
          <label className="block text-sm">{tr('الحالة الجديدة', 'New status')}
            <select value={next} onChange={e => setNext(e.target.value)} className="mt-1 block w-full rounded border border-slate-400 p-2"><option value="">{tr('اختر حالة', 'Choose status')}</option>{transitions[item.status].map(status => <option key={status} value={status}>{label(status)}</option>)}</select></label>
          <label className="block text-sm">{tr('السبب (يظهر ضمن سجل الطلب؛ لا تضع معلومات حساسة)', 'Reason (visible in request history; do not include sensitive information)')}
            <textarea value={reason} onChange={e => setReason(e.target.value)} maxLength={2000} className="mt-1 block w-full rounded border border-slate-400 p-2" /></label>
          <button type="button" disabled={busy || !next || !reason.trim()} onClick={() => void changeStatus()} className="rounded bg-slate-900 px-4 py-2 text-sm text-white disabled:opacity-50">{busy ? tr('جارٍ الحفظ…', 'Saving…') : tr('تأكيد تحديث الحالة', 'Confirm status update')}</button>
        </div>}
      </article>)}
      <div className="flex flex-wrap gap-2"><button type="button" disabled={loading || busy || page === 1} onClick={() => { setSuccess(''); void load(page - 1); }} className="rounded border px-3 py-1 disabled:opacity-50">{tr('السابق', 'Previous')}</button><span className="px-2 py-1 text-sm">{tr('صفحة', 'Page')} {page}</span><button type="button" disabled={loading || busy || !hasMore} onClick={() => { setSuccess(''); void load(page + 1); }} className="rounded border px-3 py-1 disabled:opacity-50">{tr('التالي', 'Next')}</button><button type="button" disabled={loading || busy} onClick={() => { setSuccess(''); void load(page); }} className="rounded border px-3 py-1">{tr('تحديث القائمة', 'Refresh')}</button></div>
    </div>}
  </section>;
}
