import React, { useCallback, useEffect, useState } from 'react';
import { FileCheck, RefreshCw, Send, ShieldCheck, Clock3, Pencil } from 'lucide-react';
import { createStudioApi } from '../services/studioApi.mjs';

type ServiceField = [string, string, number, boolean, string];
type ServiceDefinition = {
  key: string;
  ar: string;
  en: string;
  scope?: string;
  scope_en?: string;
  requirements?: string;
  requirements_en?: string;
  fields: ServiceField[];
};
type ServiceRequest = {
  id: string;
  number?: string;
  service: string;
  title: string;
  payload: Record<string, string>;
  status: string;
  revision: number;
  created_at?: string;
  updated_at?: string;
};
type CatalogResponse = {
  services?: ServiceDefinition[];
  statusLabels?: Record<string, string>;
  statusLabelsEn?: Record<string, string>;
};

export const ServiceRequestsPanel: React.FC<{ language: string }> = ({ language }) => {
  const isAr = language === 'ar';
  const [api] = useState(() => createStudioApi());
  const [catalog, setCatalog] = useState<ServiceDefinition[]>([]);
  const [requests, setRequests] = useState<ServiceRequest[]>([]);
  const [statusLabels, setStatusLabels] = useState<Record<string, string>>({});
  const [statusLabelsEn, setStatusLabelsEn] = useState<Record<string, string>>({});
  const [selectedServiceKey, setSelectedServiceKey] = useState('formation');
  const [title, setTitle] = useState('');
  const [values, setValues] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [submittingId, setSubmittingId] = useState<string | null>(null);
  const [editingRequestId, setEditingRequestId] = useState<string | null>(null);
  const [editingRevision, setEditingRevision] = useState<number | null>(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const selectedService = catalog.find(item => item.key === selectedServiceKey);

  const refresh = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [catalogResult, requestResult] = await Promise.all([
        api.listServiceCatalog() as Promise<CatalogResponse>,
        api.listServiceRequests() as Promise<{ requests?: ServiceRequest[] }>
      ]);
      setCatalog(Array.isArray(catalogResult.services) ? catalogResult.services : []);
      setStatusLabels(catalogResult.statusLabels || {});
      setStatusLabelsEn(catalogResult.statusLabelsEn || {});
      setRequests(Array.isArray(requestResult.requests) ? requestResult.requests : []);
    } catch {
      setError(isAr
        ? 'تعذر تحميل خدمات قبس وطلباتك من الخادم. حدّث الصفحة وحاول مجدداً.'
        : 'Could not load QABS services and your requests from the server. Refresh and try again.');
    } finally {
      setLoading(false);
    }
  }, [api, isAr]);

  useEffect(() => { void refresh(); }, [refresh]);

  useEffect(() => {
    if (!selectedService || editingRequestId) return;
    setTitle(isAr ? selectedService.ar : selectedService.en);
    setValues({});
  }, [selectedServiceKey, catalog, isAr, editingRequestId]);

  const handleSave = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!selectedService || saving) return;
    const payload = Object.fromEntries(selectedService.fields.map(([key]) => [key, (values[key] || '').trim()]));
    const missing = selectedService.fields.find(([key, , , required]) => required && !payload[key]);
    if (missing) {
      setError(isAr ? 'أكمل الحقول المطلوبة قبل حفظ الطلب.' : 'Complete the required fields before saving.');
      return;
    }
    if (!title.trim()) {
      setError(isAr ? 'أدخل عنواناً للطلب.' : 'Enter a request title.');
      return;
    }
    setSaving(true);
    setError('');
    setNotice('');
    try {
      if (editingRequestId && editingRevision !== null) {
        await api.updateServiceRequest(editingRequestId, { revision: editingRevision, title: title.trim(), payload });
        setNotice(isAr
          ? 'تم تحديث المسودة على الخادم. يمكنك إرسالها للمراجعة بعد اكتمال البيانات.'
          : 'The server draft was updated. You can submit it for review when the details are complete.');
      } else {
        await api.createServiceRequest({
          service: selectedService.key,
          title: title.trim(),
          payload,
          attempt_id: crypto.randomUUID()
        });
        setNotice(isAr
          ? 'حُفظ الطلب في قاعدة بيانات المعاينة كمسودة. لم يتم تحصيل مبلغ أو تنفيذ إجراء خارجي.'
          : 'The request was saved as a draft in the Preview database. No payment or external action was performed.');
      }
      setEditingRequestId(null);
      setEditingRevision(null);
      setValues({});
      await refresh();
    } catch {
      setError(isAr
        ? 'تعذر حفظ الطلب. تحقق من البيانات وجلسة الدخول ثم حاول مجدداً.'
        : 'The request could not be saved. Check the fields and your sign-in session, then try again.');
    } finally {
      setSaving(false);
    }
  };

  const handleEdit = (request: ServiceRequest) => {
    if (submittingId || saving || !['draft', 'needs_information'].includes(request.status)) return;
    setSelectedServiceKey(request.service);
    setTitle(request.title);
    setValues(Object.fromEntries(Object.entries(request.payload || {}).map(([key, value]) => [key, String(value ?? '')])));
    setEditingRequestId(request.id);
    setEditingRevision(request.revision);
    setError('');
    setNotice('');
    window.requestAnimationFrame(() => document.getElementById('service-request-form')?.scrollIntoView({ behavior: 'smooth', block: 'start' }));
  };

  const handleSubmit = async (request: ServiceRequest) => {
    if (submittingId) return;
    setSubmittingId(request.id);
    setError('');
    setNotice('');
    try {
      await api.submitServiceRequest(request.id, request.revision);
      setNotice(isAr ? 'أُرسل الطلب إلى قائمة المراجعة الداخلية.' : 'The request was sent to the internal review queue.');
      await refresh();
    } catch {
      setError(isAr
        ? 'تعذر إرسال الطلب للمراجعة. حدّث القائمة وتحقق من حالة الطلب.'
        : 'Could not submit the request. Refresh the list and check its current status.');
    } finally {
      setSubmittingId(null);
    }
  };

  const serviceName = (key: string) => {
    const service = catalog.find(item => item.key === key);
    return service ? (isAr ? service.ar : service.en) : key;
  };
  const statusName = (status: string) => (isAr ? statusLabels : statusLabelsEn)[status] || status;
  const dateLabel = (value?: string) => {
    if (!value) return '';
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? '' : date.toLocaleDateString(isAr ? 'ar-YE' : 'en-US');
  };

  return (
    <section className="space-y-5" aria-live="polite">
      <header className="rounded-2xl bg-gradient-to-r from-[#03131D] via-[#004457] to-[#03131D] p-6 text-white shadow-sm">
        <div className="flex flex-wrap items-center gap-2 text-[#E5C158]">
          <FileCheck className="h-5 w-5" />
          <span className="text-xs font-black">{isAr ? 'خدمات قبس الرقمية' : 'QABS Digital Services'}</span>
        </div>
        <h2 className="mt-2 text-xl font-black">{isAr ? 'طلبات الخدمات ومتابعتها' : 'Service requests & tracking'}</h2>
        <p className="mt-2 max-w-3xl text-sm text-slate-200">
          {isAr
            ? 'قدّم طلبك وتابع حالته من مساحة العمل. تُحفظ البيانات في الخادم ولا يتم تنفيذ خدمة خارجية أو تحصيل أموال تلقائياً.'
            : 'Create a request and track it from your workspace. Data is stored on the server; no external service or payment is executed automatically.'}
        </p>
      </header>

      {error && <div role="alert" className="rounded-xl border border-rose-300 bg-rose-50 px-4 py-3 text-sm font-semibold text-rose-800">{error}</div>}
      {notice && <div role="status" className="rounded-xl border border-emerald-300 bg-emerald-50 px-4 py-3 text-sm font-semibold text-emerald-900">{notice}</div>}

      <div className="grid grid-cols-1 gap-5 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
        <form id="service-request-form" onSubmit={handleSave} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-[#071D2B] space-y-4">
          <div className="flex items-center justify-between gap-3">
            <h3 className="font-black text-[#004457] dark:text-white">{isAr ? 'تقديم طلب خدمة' : 'Create a service request'}</h3>
            <span className="rounded-full bg-slate-100 px-3 py-1 text-[10px] font-bold text-slate-600 dark:bg-slate-800 dark:text-slate-300">{isAr ? 'حفظ خادمي' : 'Server-backed'}</span>
          </div>

          <label className="block space-y-1">
            <span className="text-xs font-bold text-slate-600 dark:text-slate-300">{isAr ? 'نوع الخدمة' : 'Service'}</span>
            <select value={selectedServiceKey} onChange={event => setSelectedServiceKey(event.target.value)} disabled={loading || catalog.length === 0 || editingRequestId !== null} className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 outline-none focus:border-[#C8A24A] dark:border-slate-700 dark:bg-slate-900 dark:text-white">
              {catalog.map(item => <option key={item.key} value={item.key}>{isAr ? item.ar : item.en}</option>)}
            </select>
          </label>

          {selectedService && (
            <div className="rounded-xl bg-slate-50 p-3 text-xs leading-6 text-slate-600 dark:bg-slate-900 dark:text-slate-300">
              <p>{isAr ? selectedService.scope : selectedService.scope_en}</p>
              <p className="mt-1 text-[11px] text-slate-500">{isAr ? selectedService.requirements : selectedService.requirements_en}</p>
            </div>
          )}

          <label className="block space-y-1">
            <span className="text-xs font-bold text-slate-600 dark:text-slate-300">{isAr ? 'عنوان الطلب' : 'Request title'}</span>
            <input value={title} onChange={event => setTitle(event.target.value)} maxLength={160} required className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 outline-none focus:border-[#C8A24A] dark:border-slate-700 dark:bg-slate-900 dark:text-white" />
          </label>

          {selectedService?.fields.map(([key, labelAr, maxLength, required, labelEn]) => (
            <label key={key} className="block space-y-1">
              <span className="text-xs font-bold text-slate-600 dark:text-slate-300">{isAr ? labelAr : labelEn}{required ? ' *' : ''}</span>
              {maxLength > 350 ? (
                <textarea value={values[key] || ''} onChange={event => setValues(previous => ({ ...previous, [key]: event.target.value }))} maxLength={maxLength} required={required} rows={3} className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 outline-none focus:border-[#C8A24A] dark:border-slate-700 dark:bg-slate-900 dark:text-white" />
              ) : (
                <input value={values[key] || ''} onChange={event => setValues(previous => ({ ...previous, [key]: key === 'state' ? event.target.value.toUpperCase() : event.target.value }))} maxLength={maxLength} required={required} className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 outline-none focus:border-[#C8A24A] dark:border-slate-700 dark:bg-slate-900 dark:text-white" />
              )}
            </label>
          ))}

          <button type="submit" disabled={saving || loading || !selectedService} className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#0B2A43] px-4 py-3 text-sm font-black text-white transition hover:bg-[#123b5b] disabled:cursor-not-allowed disabled:opacity-50">
            <FileCheck className="h-4 w-4" />
            {saving ? (isAr ? 'جارٍ الحفظ…' : 'Saving…') : editingRequestId ? (isAr ? 'حفظ التعديلات' : 'Save changes') : (isAr ? 'حفظ الطلب كمسودة' : 'Save request as draft')}
          </button>
          {editingRequestId && (
            <button type="button" onClick={() => { setEditingRequestId(null); setEditingRevision(null); setValues({}); setError(''); }} disabled={saving} className="w-full rounded-xl border border-slate-300 px-4 py-2.5 text-xs font-bold text-slate-600 disabled:opacity-50 dark:border-slate-700 dark:text-slate-300">
              {isAr ? 'إلغاء التعديل' : 'Cancel editing'}
            </button>
          )}
          <p className="text-[11px] leading-5 text-slate-500">
            {isAr ? 'لا ترفق كلمات مرور أو مفاتيح API أو أرقاماً ضريبية أو مستندات هوية حساسة.' : 'Do not enter passwords, API keys, tax identifiers or sensitive identity documents.'}
          </p>
        </form>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-[#071D2B] space-y-4">
          <div className="flex items-center justify-between gap-3">
            <h3 className="font-black text-[#004457] dark:text-white">{isAr ? 'طلباتي' : 'My requests'} <span className="text-xs text-slate-400">({requests.length})</span></h3>
            <button type="button" onClick={() => void refresh()} disabled={loading} className="inline-flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-xs font-bold text-slate-600 hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-900">
              <RefreshCw className="h-3.5 w-3.5" />
              {isAr ? 'تحديث' : 'Refresh'}
            </button>
          </div>

          {loading ? (
            <div className="py-10 text-center text-sm text-slate-500">{isAr ? 'جارٍ تحميل الطلبات…' : 'Loading requests…'}</div>
          ) : requests.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-300 px-4 py-10 text-center dark:border-slate-700">
              <FileCheck className="mx-auto h-9 w-9 text-slate-300" />
              <p className="mt-3 text-sm font-bold text-slate-600 dark:text-slate-300">{isAr ? 'لا توجد طلبات خدمات بعد.' : 'No service requests yet.'}</p>
            </div>
          ) : (
            <div className="space-y-3">
              {requests.map(request => {
                const canSubmit = request.status === 'draft' || request.status === 'needs_information';
                const statusTone = request.status === 'completed' ? 'bg-emerald-100 text-emerald-800' : request.status === 'rejected' ? 'bg-rose-100 text-rose-800' : 'bg-amber-100 text-amber-900';
                return (
                  <article key={request.id} className="rounded-xl border border-slate-200 p-4 dark:border-slate-700">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-[10px] font-bold tracking-wide text-slate-400">{request.number || request.id}</p>
                        <h4 className="mt-1 break-words text-sm font-black text-[#004457] dark:text-white">{request.title}</h4>
                        <p className="mt-1 text-xs text-slate-500">{serviceName(request.service)}</p>
                      </div>
                      <span className={`rounded-full px-2.5 py-1 text-[10px] font-bold ${statusTone}`}>{statusName(request.status)}</span>
                    </div>
                    <div className="mt-3 flex flex-wrap items-center gap-3 text-[10px] text-slate-500">
                      <span className="inline-flex items-center gap-1"><Clock3 className="h-3 w-3" />{dateLabel(request.updated_at || request.created_at)}</span>
                      <span>{isAr ? `المراجعة رقم ${request.revision}` : `Revision ${request.revision}`}</span>
                    </div>
                    {Object.entries(request.payload || {}).slice(0, 3).map(([key, value]) => (
                      <p key={key} className="mt-2 break-words text-[11px] text-slate-500">{key}: {String(value)}</p>
                    ))}
                    {(request.status === 'draft' || request.status === 'needs_information') && (
                      <button type="button" onClick={() => handleEdit(request)} disabled={saving || submittingId !== null} className="mt-3 mr-2 inline-flex items-center gap-2 rounded-lg border border-slate-300 px-3 py-2 text-xs font-bold text-slate-700 disabled:cursor-not-allowed disabled:opacity-50 dark:border-slate-700 dark:text-slate-200">
                        <Pencil className="h-3.5 w-3.5" />
                        {editingRequestId === request.id ? (isAr ? 'قيد التعديل' : 'Editing') : (isAr ? 'تعديل' : 'Edit')}
                      </button>
                    )}
                    {canSubmit && (
                      <button type="button" onClick={() => void handleSubmit(request)} disabled={submittingId !== null || editingRequestId !== null} className="mt-3 inline-flex items-center gap-2 rounded-lg bg-[#C8A24A] px-3 py-2 text-xs font-black text-slate-950 disabled:cursor-not-allowed disabled:opacity-50">
                        <Send className="h-3.5 w-3.5" />
                        {submittingId === request.id ? (isAr ? 'جارٍ الإرسال…' : 'Submitting…') : (isAr ? 'إرسال للمراجعة' : 'Submit for review')}
                      </button>
                    )}
                  </article>
                );
              })}
            </div>
          )}
        </div>
      </div>

      <div className="flex items-start gap-3 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-xs leading-5 text-slate-600 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300">
        <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#C8A24A]" />
        <p>{isAr ? 'هذه دورة طلب ومراجعة داخلية فقط. قبول العرض لا يفعّل الدفع، ولا يتم تقديم طلبات حكومية أو تنفيذ أعمال خارجية تلقائياً.' : 'This is an internal request and review workflow only. Quote acceptance does not activate payment, and no government filing or external work is performed automatically.'}</p>
      </div>
    </section>
  );
};
