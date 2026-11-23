import React, { useEffect, useRef, useState } from 'react';
import { createStudioApi } from '../services/studioApi.mjs';
import { ServiceMessages } from './ServiceMessages.tsx';
import { serviceEventLabels as eventLabels, visibleServiceEvents } from '../services/serviceRequestHistory.mjs';

type Field = [string, string, number, boolean, string];
type Service = {key: string; ar: string; en: string; fields: Field[]};
type Quote = {amount_cents: number; currency: string; scope: string; external_fees: string; schedule: string};
type ServiceRequest = {id: string; number: string; title: string; service: string; status: string; revision: number; is_owner: boolean; quote?: Quote | null; delivery?: string | null};
type RequestEvent = {kind: string; detail: string; created_at: string};
type LegacyFormation = {id: string; title: string; status: string; updated_at: string};


export function ServerServiceRequests({isAr}: {isAr: boolean}) {
  const tr = (ar: string, en: string) => isAr ? ar : en;
  const [api] = useState(() => createStudioApi());
  const historyLabels: Record<string, string[]> = eventLabels;
  const [services,setServices]=useState<Service[]>([]);
  const [labels,setLabels]=useState<Record<string,string>>({});
  const [labelsEn,setLabelsEn]=useState<Record<string,string>>({});
  const [requests,setRequests]=useState<ServiceRequest[]>([]);
  const [legacy,setLegacy]=useState<LegacyFormation[]>([]);
  const [selected,setSelected]=useState('');
  const [title,setTitle]=useState('');
  const [editing,setEditing]=useState<{id:string;revision:number}|null>(null);
  const [values,setValues]=useState<Record<string,string>>({});
  const [page,setPage]=useState(1);const [hasMore,setHasMore]=useState(false);
  const [loading,setLoading]=useState(true);const [busy,setBusy]=useState(false);
  const [error,setError]=useState('');const [notice,setNotice]=useState('');
  const pending=useRef(false);const attempt=useRef<{payload:string;id:string}|null>(null);
  const generation=useRef(0);
  const detailGeneration=useRef(0);
  const [details,setDetails]=useState<{request:ServiceRequest;events:RequestEvent[]}|null>(null);
  const [detailLoading,setDetailLoading]=useState('');
  const [quoteConfirm,setQuoteConfirm]=useState(false);
  const [deliveryConfirm,setDeliveryConfirm]=useState(false);
  const [revisionReason,setRevisionReason]=useState('');
  const chosen=services.find(x=>x.key===selected);
  const field='w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-slate-900';
  async function loadRequests(p=1) {
    const g=++generation.current;
    detailGeneration.current++;setDetails(null);setDetailLoading('');setQuoteConfirm(false);setDeliveryConfirm(false);setRevisionReason('');
    try {
      const result=await api.listServiceRequests(p);if(g!==generation.current)return;
      const owned=(result.requests || []).filter((r: ServiceRequest)=>r.is_owner === true);
      setRequests(prev=>p===1?owned:[...prev,...owned]);if(p===1)setLegacy(Array.isArray(result.legacyFormation)?result.legacyFormation:[]);setPage(p);setHasMore(result.hasMore===true);setError('');
    } catch {if(g===generation.current){setError(tr('تعذر تحميل الطلبات من الخادم. حاول مجدداً بعد التحقق من الجلسة.','Could not load server requests. Check your session and retry.'));setRequests([]);setLegacy([]);setHasMore(false);}}
  }
  useEffect(()=>{let active=true;(async()=>{try{
    const cat=await api.listServiceCatalog();if(!active)return;
    setServices(cat.services||[]);setSelected(cat.services?.[0]?.key||'');setLabels(cat.statusLabels||{});setLabelsEn(cat.statusLabelsEn||{});
    await loadRequests();
  }catch{if(active)setError(tr('تعذر تحميل كتالوج الخدمات الخادمي.','Could not load the server service catalog.'));}finally{if(active)setLoading(false);}})();return()=>{active=false;generation.current++;detailGeneration.current++};},[]);
  async function showDetails(r: ServiceRequest){
    if(details?.request.id===r.id){detailGeneration.current++;setDetails(null);setDetailLoading('');return;}
    const g=++detailGeneration.current;setDetails(null);setQuoteConfirm(false);setDeliveryConfirm(false);setRevisionReason('');setDetailLoading(r.id);setError('');
    try{
      const response=await api.getServiceRequest(r.id);
      if(g!==detailGeneration.current)return;
      if(response?.request?.id!==r.id || response?.request?.is_owner!==true) throw new Error('request_unavailable');
      setDetails({request:response.request,events:visibleServiceEvents(response.events)});
    }catch{if(g===detailGeneration.current)setError(tr('تعذر تحميل تفاصيل الطلب؛ تحقق من الجلسة وأعد المحاولة.','Could not load request details. Check your session and retry.'));}
    finally{if(g===detailGeneration.current)setDetailLoading('');}
  }
  async function acceptQuote(){
    const current=details?.request;
    if(pending.current || !current || !current.is_owner || current.status!=='quoted' || !current.quote || !quoteConfirm)return;
    pending.current=true;setBusy(true);setError('');setNotice('');
    try{
      await api.acceptServiceQuote(current.id,current.revision);
      setNotice(tr('اعتمدت العرض. لم يُحصّل أي مبلغ ولم يبدأ التنفيذ تلقائياً.','Quote accepted. No payment was collected and work did not start automatically.'));
      await loadRequests();
    }catch(err:any){setError(err?.status===409?tr('تغير العرض أو حالة الطلب. حدّث القائمة وراجع العرض الحالي قبل المحاولة.','The quote or request changed. Refresh and review the current quote before retrying.'):tr('تعذر تأكيد اعتماد العرض. حدّث القائمة وتحقق من الحالة قبل إعادة المحاولة.','Could not confirm acceptance. Refresh and check the status before retrying.'));}
    finally{pending.current=false;setBusy(false);}
  }
  async function respondToDelivery(action:'accept'|'revision'){
    const current=details?.request;
    if(pending.current || !current || !current.is_owner || current.status!=='delivered' || !current.delivery || (action==='accept'&&!deliveryConfirm) || (action==='revision'&&!revisionReason.trim()))return;
    pending.current=true;setBusy(true);setError('');setNotice('');
    try{
      if(action==='accept')await api.acceptServiceDelivery(current.id,current.revision);
      else await api.requestServiceRevision(current.id,current.revision,revisionReason.trim());
      setNotice(action==='accept'?tr('تم اعتماد التسليم في الطلب.','Delivery accepted in the request.'):tr('تم تسجيل طلب التعديل. لم يُرسل إشعار تلقائياً من هذه الواجهة.','Revision requested. This interface did not automatically send a notification.'));
      await loadRequests();
    }catch(err:any){setError(err?.status===409?tr('تغير الطلب. حدّث القائمة وراجع التسليم قبل المحاولة.','The request changed. Refresh and review delivery before retrying.'):tr('تعذر تأكيد الإجراء. حدّث القائمة وتحقق من الحالة قبل إعادة المحاولة.','Could not confirm the action. Refresh and check its status before retrying.'));}
    finally{pending.current=false;setBusy(false);}
  }
  async function saveDraft(event: React.FormEvent){
    event.preventDefault();if(pending.current||!chosen)return;
    const payload: Record<string,string>={};
    for(const [key,,max,required] of chosen.fields){const value=(values[key]||'').trim();if(required&&!value){setError(tr('أكمل الحقول المطلوبة.','Complete the required fields.'));return;}payload[key]=key==='state'?value.toUpperCase():value.slice(0,max);}
    const body={service:chosen.key,title:title.trim(),payload};
    if(!body.title){setError(tr('أدخل عنوان الطلب.','Enter a request title.'));return;}
    const signature=JSON.stringify(body);if(!editing&&(!attempt.current||attempt.current.payload!==signature))attempt.current={payload:signature,id:crypto.randomUUID()};
    pending.current=true;setBusy(true);setError('');setNotice('');
    try{
      if(editing) await api.updateServiceRequest(editing.id,{revision:editing.revision,title:body.title,payload:body.payload});
      else await api.createServiceRequest({...body,attempt_id:attempt.current!.id});
      attempt.current=null;setEditing(null);setTitle('');setValues({});
      setNotice(tr('حُفظ الطلب على الخادم. لإرساله للمراجعة اختر «إرسال للمراجعة» من القائمة.','Request saved on the server. Select “Submit for review” in the list to submit it.'));
      await loadRequests();
    }catch{setError(editing ? tr('تعذر حفظ التعديل. حدّث القائمة وافتح الطلب من جديد للتحقق من أحدث نسخة.','Could not save the edit. Refresh the list and reopen the request to check its latest revision.') : tr('تعذر تأكيد حفظ المسودة. أعد المحاولة دون تغيير البيانات لتجنب التكرار.','Could not confirm that the draft was saved. Retry without changing its details to avoid duplication.'));}
    finally{pending.current=false;setBusy(false);}
  }
  async function editRequest(r: ServiceRequest){
    if(pending.current)return;pending.current=true;setBusy(true);setError('');setNotice('');
    try{
      const response=await api.getServiceRequest(r.id);const current=response.request;
      if(!current?.is_owner || !['draft','needs_information'].includes(current.status) || !services.some(s=>s.key===current.service)) throw new Error('request_unavailable');
      setSelected(current.service);setTitle(current.title);setValues(current.payload||{});setEditing({id:current.id,revision:current.revision});
    }catch{setError(tr('تعذر فتح الطلب للتعديل. حدّث القائمة وتحقق من الجلسة.','Could not open the request for editing. Refresh the list and check your session.'));}
    finally{pending.current=false;setBusy(false);}
  }
  async function submitRequest(r: ServiceRequest){
    if(pending.current)return;pending.current=true;setBusy(true);setError('');setNotice('');
    try{
      await api.submitServiceRequest(r.id,r.revision);
      setNotice(tr('أُرسل الطلب للمراجعة. هذا لا يعني الدفع أو قبول جهة خارجية أو بدء التنفيذ.','Request submitted for review. This does not mean payment, external approval or execution.'));
      await loadRequests();
    }catch{setError(tr('تعذر تأكيد الإرسال. حدّث القائمة وتحقق من الحالة قبل إعادة المحاولة.','Could not confirm submission. Refresh the list and check its status before retrying.'));}
    finally{pending.current=false;setBusy(false);}
  }
  return <section id="server-service-requests" className="space-y-4 rounded-xl border border-amber-200 bg-amber-50 p-4 text-slate-900" aria-labelledby="server-requests-title">
    <h2 id="server-requests-title" className="text-lg font-bold">{tr('طلبات الخدمات الخادمية','Server service requests')}</h2>
    <p className="text-sm">{tr('احفظ طلبك ثم أرسله للمراجعة. لا تضع كلمات مرور أو مفاتيح أو بيانات دفع أو وثائق هوية. لا يحدث تحصيل أو تنفيذ تلقائي.','Save your request, then submit it for review. Do not enter passwords, keys, payment data or identity documents. No payment or external work occurs automatically.')}</p>
    {loading&&<p role="status">{tr('جارٍ تحميل الخدمات والطلبات…','Loading services and requests…')}</p>}
    {error&&<p role="alert" className="text-red-800">{error}</p>}{notice&&<p role="status" className="text-green-800">{notice}</p>}
    {!loading&&services.length>0&&<form onSubmit={saveDraft} className="grid gap-3 sm:grid-cols-2">
      <label>{tr('الخدمة','Service')}<select className={field} disabled={!!editing} value={selected} onChange={e=>{setSelected(e.target.value);setValues({});attempt.current=null;}}>{services.map(s=><option key={s.key} value={s.key}>{isAr?s.ar:s.en}</option>)}</select></label>
      <label>{tr('عنوان الطلب','Request title')}<input className={field} required maxLength={160} value={title} onChange={e=>setTitle(e.target.value)} /></label>
      {chosen?.fields.map(([key,ar,max,required,en])=><label key={key}>{isAr?ar:en}{required?' *':''}<input className={field} required={required} maxLength={max} value={values[key]||''} onChange={e=>setValues(v=>({...v,[key]:e.target.value}))}/></label>)}
      <button disabled={busy||!title.trim()} className="rounded-lg bg-[#0B2A43] px-4 py-2 text-white disabled:opacity-50 sm:col-span-2">{editing?tr('حفظ التعديلات','Save changes'):tr('حفظ مسودة الطلب','Save request draft')}</button>
      {editing&&<button type="button" onClick={()=>{setEditing(null);setTitle('');setValues({});}} className="underline sm:col-span-2">{tr('إلغاء التعديل','Cancel edit')}</button>}
    </form>}
    <div className="flex items-center justify-between gap-2"><h3 className="font-bold">{tr('طلباتي','My requests')}</h3><button type="button" disabled={busy} className="underline" onClick={()=>void loadRequests()}>{tr('تحديث القائمة','Refresh list')}</button></div>
    {requests.length>0?<ul className="space-y-2">{requests.map(r=><li key={r.id} className="rounded-lg bg-white p-3">
      <strong>{r.title}</strong><div className="text-sm">{r.number} · {(isAr?labels:labelsEn)[r.status]||r.status}</div>
      <button type="button" disabled={busy||!!detailLoading} onClick={()=>void showDetails(r)} className="mt-2 me-2 rounded-lg border border-slate-500 px-3 py-2 disabled:opacity-50">{details?.request.id===r.id?tr('إغلاق التفاصيل','Close details'):tr('عرض التفاصيل والسجل','View details and history')}</button>
      {detailLoading===r.id&&<p role="status" className="text-sm">{tr('جارٍ تحميل التفاصيل…','Loading details…')}</p>}
      {details?.request.id===r.id&&<div className="mt-3 rounded-lg border border-slate-200 p-3">
        <p className="text-sm font-semibold">{tr('الحالة الحالية:','Current status:')} {(isAr?labels:labelsEn)[details.request.status]||details.request.status}</p>
        {details.request.quote && Number.isSafeInteger(details.request.quote.amount_cents) && details.request.quote.amount_cents >= 0 && ['USD','SAR','AED'].includes(details.request.quote.currency) && <div className="mt-3 rounded border border-amber-300 bg-amber-50 p-3 text-sm">
          <h4 className="font-semibold">{tr('عرض الخدمة','Service quote')}</h4>
          <p>{tr('أتعاب الخدمة:','Service fee:')} {(details.request.quote.amount_cents / 100).toFixed(2)} {details.request.quote.currency}</p>
          <p className="mt-2 font-semibold">{tr('نطاق العمل','Scope of work')}</p><p className="whitespace-pre-wrap break-words">{details.request.quote.scope}</p>
          <p className="mt-2 font-semibold">{tr('رسوم الجهات الخارجية','External fees')}</p><p className="whitespace-pre-wrap break-words">{details.request.quote.external_fees}</p>
          <p className="mt-2 font-semibold">{tr('المدة أو الجدول','Schedule')}</p><p className="whitespace-pre-wrap break-words">{details.request.quote.schedule}</p>
          <p className="mt-2">{tr('اعتماد العرض لا يُحصّل المال تلقائياً ولا يضمن قبول جهة خارجية أو بدء العمل.','Accepting the quote does not collect payment, guarantee third-party approval or automatically start work.')}</p>
          {details.request.status==='quoted' && <div className="mt-2 space-y-2"><label className="flex gap-2"><input type="checkbox" checked={quoteConfirm} onChange={e=>setQuoteConfirm(e.target.checked)} disabled={busy}/>{tr('راجعت أتعاب الخدمة والرسوم الخارجية والنطاق والمدة وأوافق على العرض.','I reviewed the fee, external fees, scope and schedule and accept the quote.')}</label><button type="button" disabled={busy||!quoteConfirm} onClick={()=>void acceptQuote()} className="rounded bg-[#0B2A43] px-3 py-2 text-white disabled:opacity-50">{tr('تأكيد اعتماد العرض','Confirm quote acceptance')}</button></div>}
        </div>}
        {details.request.delivery && <div className="mt-3 rounded border border-slate-300 bg-slate-50 p-3 text-sm">
          <h4 className="font-semibold">{tr('تفاصيل التسليم','Delivery details')}</h4><p className="whitespace-pre-wrap break-words">{details.request.delivery}</p>
          {details.request.status==='delivered' && <div className="mt-3 space-y-2">
            <label className="flex gap-2"><input type="checkbox" checked={deliveryConfirm} onChange={e=>setDeliveryConfirm(e.target.checked)} disabled={busy}/>{tr('راجعت التسليم وأوافق على اعتماده.','I reviewed the delivery and accept it.')}</label>
            <button type="button" disabled={busy||!deliveryConfirm} onClick={()=>void respondToDelivery('accept')} className="rounded bg-[#0B2A43] px-3 py-2 text-white disabled:opacity-50">{tr('تأكيد اعتماد التسليم','Confirm delivery acceptance')}</button>
            <label className="block">{tr('أو اذكر التعديل المطلوب (لا تضع معلومات حساسة)','Or describe the revision needed (do not include sensitive information)')}<textarea maxLength={2000} value={revisionReason} onChange={e=>setRevisionReason(e.target.value)} className="mt-1 block w-full rounded border border-slate-400 p-2" disabled={busy}/></label>
            <button type="button" disabled={busy||!revisionReason.trim()} onClick={()=>void respondToDelivery('revision')} className="rounded border border-slate-500 px-3 py-2 disabled:opacity-50">{tr('طلب تعديل التسليم','Request delivery revision')}</button>
          </div>}
        </div>}
        <ServiceMessages key={r.id} isAr={isAr} requestId={r.id} audience="owner" />
        <h4 className="mt-3 font-semibold">{tr('سجل الطلب','Request history')}</h4>
        {details.events.length?<ol className="mt-2 space-y-2">{details.events.map((entry,index)=><li key={`${entry.created_at}-${index}`} className="text-sm">
          <span>{historyLabels[entry.kind][isAr?0:1]}</span>{entry.created_at&&<time className="ms-2 text-slate-600" dateTime={entry.created_at}>{entry.created_at}</time>}
          {['status_changed','revision_requested'].includes(entry.kind)&&entry.detail&&<p className="whitespace-pre-wrap break-words">{entry.detail}</p>}
        </li>)}</ol>:<p className="text-sm">{tr('لا توجد تحديثات معروضة حالياً.','No updates to display yet.')}</p>}
        <p className="mt-3 text-xs text-slate-600">{tr('يعرض السجل تحديثات الطلب فقط، وليس دليلاً على الدفع أو التنفيذ الخارجي.','History shows request updates only; it does not prove payment or external execution.')}</p>
      </div>}
      {['draft','needs_information'].includes(r.status)&&<button type="button" disabled={busy} onClick={()=>void editRequest(r)} className="mt-2 me-2 rounded-lg border border-slate-500 px-3 py-2 disabled:opacity-50">{tr('تعديل الطلب','Edit request')}</button>}
      {['draft','needs_information'].includes(r.status)&&<button type="button" disabled={busy} onClick={()=>void submitRequest(r)} className="mt-2 rounded-lg bg-[#0B2A43] px-3 py-2 text-white disabled:opacity-50">{tr('إرسال للمراجعة','Submit for review')}</button>}
    </li>)}</ul>:<p>{tr('لا توجد طلبات محمّلة حالياً.','No requests currently loaded.')}</p>}
    {legacy.length>0&&<section className="rounded-lg border border-slate-300 bg-white p-3" aria-label={tr('طلبات التأسيس السابقة','Previous formation requests')}>
      <h3 className="font-bold">{tr('طلبات التأسيس السابقة','Previous formation requests')}</h3>
      <p className="text-sm text-slate-600">{tr('هذه طلبات سابقة غير مرتبطة بنظام الخدمات الجديد؛ تُعرض للمتابعة فقط. يعرض الخادم حتى 100 طلب سابق.','These previous requests are not linked to the new service workflow and are shown for reference only. The server returns up to 100 previous requests.')}</p>
      <ul className="mt-2 space-y-2">{legacy.map(r=><li key={r.id} className="rounded border border-slate-200 p-2"><strong>{r.title}</strong><div className="break-all text-sm">{r.id} · {(isAr?labels:labelsEn)[r.status]||r.status}</div>{r.updated_at&&<p className="text-xs text-slate-600">{tr('آخر تحديث:','Last updated:')} <time dateTime={r.updated_at}>{r.updated_at}</time></p>}</li>)}</ul>
    </section>}
    {hasMore&&<button type="button" onClick={()=>void loadRequests(page+1)} className="underline">{tr('تحميل المزيد','Load more')}</button>}
  </section>;
}
