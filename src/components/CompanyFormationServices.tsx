import React, { useEffect, useMemo, useState } from 'react';
import { ArrowLeft, ArrowRight, Building2, CheckCircle2, ClipboardList, Loader2, Send, X } from 'lucide-react';

type ServiceKey = 'formation' | 'ein' | 'registered_agent' | 'us_llc' | 'compliance' | 'annual_report' | 'company_renewal';
type Field = { key: string; labelAr: string; labelEn: string; required?: boolean; type?: 'text' | 'textarea' | 'select'; options?: { value: string; ar: string; en: string }[]; maxLength?: number };
type Service = { key: ServiceKey; titleAr: string; titleEn: string; descriptionAr: string; descriptionEn: string; fields: Field[] };
type RequestRow = { id: string; number?: string; title: string; service: string; status: string; created_at?: string; updated_at?: string };

const states = 'AL AK AZ AR CA CO CT DE DC FL GA HI ID IL IN IA KS KY LA ME MD MA MI MN MS MO MT NE NV NH NJ NM NY NC ND OH OK OR PA RI SC SD TN TX UT VT VA WA WV WI WY'.split(' ');
const stateOptions = states.map(value => ({ value, ar: value, en: value }));
const services: Service[] = [
 { key:'formation', titleAr:'تأسيس الشركات', titleEn:'Company formation', descriptionAr:'طلب تأسيس كيان أمريكي ومتابعة خطواته.', descriptionEn:'Request US entity formation and track its progress.', fields:[
  {key:'company_name',labelAr:'اسم الشركة المقترح',labelEn:'Proposed company name',required:true,maxLength:160},
  {key:'state',labelAr:'الولاية الأمريكية',labelEn:'US state',required:true,type:'select',options:stateOptions},
  {key:'activity',labelAr:'وصف النشاط التجاري',labelEn:'Business activity',required:true,type:'textarea',maxLength:1500}
 ]},
 { key:'ein', titleAr:'استخراج EIN', titleEn:'EIN application', descriptionAr:'إعداد ومتابعة طلب رقم التعريف الضريبي الفيدرالي.', descriptionEn:'Prepare and track a federal EIN request.', fields:[
  {key:'company_name',labelAr:'اسم الشركة',labelEn:'Company name',required:true,maxLength:160},
  {key:'state',labelAr:'ولاية التأسيس (رمزان)',labelEn:'Formation state (2-letter code)',required:true,maxLength:2},
  {key:'entity_type',labelAr:'نوع الكيان',labelEn:'Entity type',required:true,maxLength:80},
  {key:'notes',labelAr:'ملاحظات إضافية',labelEn:'Additional notes',type:'textarea',maxLength:1000}
 ]},
 { key:'registered_agent', titleAr:'الوكيل المسجل', titleEn:'Registered agent', descriptionAr:'طلب تعيين وكيل مسجل أو تجديد خدمته.', descriptionEn:'Request registered-agent appointment or renewal.', fields:[
  {key:'company_name',labelAr:'اسم الشركة',labelEn:'Company name',required:true,maxLength:160},
  {key:'state',labelAr:'الولاية (رمزان)',labelEn:'State (2-letter code)',required:true,maxLength:2},
  {key:'request_type',labelAr:'نوع الطلب',labelEn:'Request type',required:true,type:'select',options:[{value:'new',ar:'تعيين جديد',en:'New appointment'},{value:'renewal',ar:'تجديد',en:'Renewal'},{value:'change',ar:'تغيير الوكيل',en:'Change agent'}]},
  {key:'term',labelAr:'مدة الخدمة المطلوبة',labelEn:'Requested service term',required:true,maxLength:80},
  {key:'notes',labelAr:'ملاحظات',labelEn:'Notes',type:'textarea',maxLength:1000}
 ]},
 { key:'us_llc', titleAr:'تأسيس US LLC', titleEn:'US LLC formation', descriptionAr:'نموذج متخصص لتأسيس شركة ذات مسؤولية محدودة في الولايات المتحدة.', descriptionEn:'Dedicated request for a US limited liability company.', fields:[
  {key:'company_name',labelAr:'اسم LLC المقترح',labelEn:'Proposed LLC name',required:true,maxLength:160},
  {key:'state',labelAr:'الولاية الأمريكية',labelEn:'US state',required:true,type:'select',options:stateOptions},
  {key:'activity',labelAr:'وصف النشاط',labelEn:'Business activity',required:true,type:'textarea',maxLength:1500},
  {key:'members_count',labelAr:'عدد الأعضاء',labelEn:'Number of members',required:true,maxLength:20},
  {key:'notes',labelAr:'ملاحظات',labelEn:'Notes',type:'textarea',maxLength:1000}
 ]},
 { key:'compliance', titleAr:'الامتثال القانوني', titleEn:'Corporate compliance', descriptionAr:'مراجعة الالتزامات القانونية والولائية للشركة.', descriptionEn:'Review company compliance obligations.', fields:[
  {key:'company',labelAr:'اسم الشركة',labelEn:'Company name',required:true,maxLength:160},
  {key:'jurisdiction',labelAr:'الولاية أو الجهة',labelEn:'State or authority',required:true,maxLength:120},
  {key:'obligation',labelAr:'الالتزام المطلوب',labelEn:'Required compliance task',required:true,type:'textarea',maxLength:1000},
  {key:'due',labelAr:'الموعد المستهدف (اختياري)',labelEn:'Target date (optional)',maxLength:100}
 ]},
 { key:'annual_report', titleAr:'التقرير السنوي', titleEn:'Annual report', descriptionAr:'مراجعة متطلبات التقرير السنوي وتجهيز طلب الخدمة.', descriptionEn:'Review annual-report requirements and prepare the service request.', fields:[
  {key:'company',labelAr:'اسم الشركة',labelEn:'Company name',required:true,maxLength:160},
  {key:'jurisdiction',labelAr:'الولاية أو الجهة',labelEn:'State or authority',required:true,maxLength:120},
  {key:'report_year',labelAr:'السنة المطلوبة',labelEn:'Report year',required:true,maxLength:4},
  {key:'details',labelAr:'تفاصيل إضافية',labelEn:'Additional details',type:'textarea',maxLength:1000}
 ]},
 { key:'company_renewal', titleAr:'تجديد الشركات', titleEn:'Company renewal', descriptionAr:'تحديد متطلبات تجديد الشركة ومتابعة الطلب.', descriptionEn:'Identify company-renewal requirements and track the request.', fields:[
  {key:'company',labelAr:'اسم الشركة',labelEn:'Company name',required:true,maxLength:160},
  {key:'jurisdiction',labelAr:'الولاية أو الجهة',labelEn:'State or authority',required:true,maxLength:120},
  {key:'renewal_year',labelAr:'سنة التجديد',labelEn:'Renewal year',required:true,maxLength:4},
  {key:'details',labelAr:'تفاصيل إضافية',labelEn:'Additional details',type:'textarea',maxLength:1000}
 ]}
];

const api = '/studio/api/services';
export const CompanyFormationServices: React.FC<{ isArabic: boolean }> = ({ isArabic }) => {
 const [selected, setSelected] = useState<Service | null>(null);
 const [values, setValues] = useState<Record<string,string>>({});
 const [requests, setRequests] = useState<RequestRow[]>([]);
 const [loading, setLoading] = useState(false);
 const [error, setError] = useState('');
 const [success, setSuccess] = useState<RequestRow | null>(null);
 const t = (ar:string,en:string) => isArabic ? ar : en;
 const loadRequests = async () => {
  try {
   const response = await fetch(`${api}/requests`, { credentials:'same-origin', headers:{Accept:'application/json'} });
   if(!response.ok) throw new Error(response.status===401 ? t('سجّل الدخول لعرض طلباتك.','Sign in to view your requests.') : t('تعذّر تحميل الطلبات.','Could not load requests.'));
   const data = await response.json();
   setRequests(Array.isArray(data.requests) ? data.requests.filter((r:RequestRow)=>services.some(s=>s.key===r.service)) : []);
  } catch(e) { setError(e instanceof Error ? e.message : t('تعذّر تحميل الطلبات.','Could not load requests.')); }
 };
 useEffect(()=>{ void loadRequests(); },[]);
 const open = (service:Service) => {
  setSelected(service); setSuccess(null); setError('');
  const initial:Record<string,string>={};
  service.fields.forEach(f=>initial[f.key]=f.options?.[0]?.value || '');
  setValues(initial);
 };
 const submit = async (event:React.FormEvent) => {
  event.preventDefault(); if(!selected) return;
  for(const field of selected.fields){ if(field.required && !values[field.key]?.trim()){setError(t(`يرجى تعبئة حقل: ${field.labelAr}`,`Please complete: ${field.labelEn}`));return;} }
  if((selected.key==='formation'||selected.key==='us_llc') && !states.includes(values.state||'')){setError(t('اختر ولاية أمريكية صحيحة.','Choose a valid US state.'));return;}
  if(['ein','registered_agent'].includes(selected.key) && values.state && !/^[A-Z]{2}$/.test(values.state)){setError(t('أدخل رمز الولاية من حرفين كبيرين.','Enter a two-letter uppercase state code.'));return;}
  setLoading(true); setError('');
  try{
   const attempt_id = crypto.randomUUID();
   const title = selected.titleAr;
   const createdResponse = await fetch(`${api}/requests`, {method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json',Accept:'application/json'},body:JSON.stringify({service:selected.key,title,payload:values,attempt_id})});
   const createdData = await createdResponse.json().catch(()=>({}));
   if(!createdResponse.ok) throw new Error(createdData.message || createdData.error || t('تعذّر حفظ الطلب.','Could not save request.'));
   const request = createdData.request as RequestRow;
   const submitResponse = await fetch(`${api}/requests/${encodeURIComponent(request.id)}/submit`, {method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json',Accept:'application/json'},body:JSON.stringify({confirm:true})});
   const submitData = await submitResponse.json().catch(()=>({}));
   if(!submitResponse.ok) throw new Error(submitData.message || submitData.error || t('تم حفظ المسودة لكن تعذّر إرسالها.','Draft saved, but submission failed.'));
   const submitted = (submitData.request || request) as RequestRow;
   setSuccess(submitted); await loadRequests();
  } catch(e){setError(e instanceof Error ? e.message : t('حدث خطأ أثناء إرسال الطلب.','Request submission failed.'));}
  finally{setLoading(false);}
 };
 const statusLabel = (status:string) => { const labels:Record<string,string>={draft:t('مسودة','Draft'),under_review:t('قيد المراجعة','Under review'),needs_information:t('بانتظار استكمال البيانات','Information required'),quoted:t('بانتظار العرض','Awaiting quote'),approved:t('تم اعتماد العرض','Quote approved'),in_progress:t('قيد التنفيذ','In progress'),delivered:t('بانتظار اعتماد التسليم','Awaiting delivery acceptance'),completed:t('مكتمل','Completed'),rejected:t('مرفوض','Rejected')}; return labels[status] || status; };
 return <section className="rounded-2xl border border-[#D5B46B]/50 bg-white dark:bg-[#071D2B] p-5 sm:p-6 space-y-5">
  <div className="flex items-start gap-3">
   <div className="w-11 h-11 rounded-xl bg-[#004457] text-[#E5C158] flex items-center justify-center"><Building2 className="w-5 h-5"/></div>
   <div><h3 className="text-lg font-black text-[#004457] dark:text-white">{t('خدمات تأسيس الشركات والامتثال','Company formation & compliance services')}</h3><p className="text-xs text-slate-500 mt-1">{t('اختر الخدمة لفتح نموذجها المستقل. يُسجّل الطلب للمراجعة، ولا يتم تحصيل أي مبلغ هنا.','Choose a service to open its dedicated form. Requests are submitted for review; no payment is collected here.')}</p></div>
  </div>
  <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3">
   {services.map(service=><article key={service.key} className="rounded-xl border border-slate-200 dark:border-slate-700 p-4 flex flex-col gap-3">
    <div><h4 className="font-black text-sm text-[#004457] dark:text-white">{t(service.titleAr,service.titleEn)}</h4><p className="text-xs text-slate-500 mt-1">{t(service.descriptionAr,service.descriptionEn)}</p></div>
    <button type="button" onClick={()=>open(service)} className="mt-auto inline-flex items-center justify-center gap-2 rounded-lg bg-gradient-to-r from-[#004457] to-[#00A896] px-3 py-2.5 text-xs font-black text-white">{t('ابدأ الآن','Start now')} {isArabic?<ArrowLeft className="w-3.5 h-3.5"/>:<ArrowRight className="w-3.5 h-3.5"/>}</button>
   </article>)}
  </div>
  <div className="border-t border-slate-100 dark:border-slate-800 pt-4 space-y-3">
   <div className="flex items-center gap-2"><ClipboardList className="w-4 h-4 text-[#00A896]"/><h4 className="font-black text-sm text-[#004457] dark:text-white">{t('طلباتي في هذا القسم','My requests in this section')}</h4></div>
   {requests.length===0 ? <p className="text-xs text-slate-500">{t('لا توجد طلبات خدمات مسجلة حتى الآن.','No service requests have been recorded yet.')}</p> : <div className="space-y-2">{requests.slice(0,8).map(r=><div key={r.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-slate-50 dark:bg-slate-900 p-3 text-xs"><div><div className="font-bold text-slate-800 dark:text-slate-100">{r.title}</div><div className="font-mono text-slate-500 mt-1">{r.number || r.id}</div></div><span className="rounded-full bg-teal-100 dark:bg-teal-950 px-2.5 py-1 font-bold text-teal-800 dark:text-teal-200">{statusLabel(r.status)}</span></div>)}</div>}
  </div>
  {selected && <div role="dialog" aria-modal="true" aria-labelledby="formation-service-title" className="fixed inset-0 z-[70] flex items-center justify-center bg-black/70 p-3 sm:p-6">
   <div className="w-full max-w-2xl max-h-[92vh] overflow-y-auto rounded-2xl bg-white dark:bg-[#071D2B] p-5 sm:p-7 shadow-2xl space-y-5">
    <div className="flex items-start justify-between gap-3"><div><h3 id="formation-service-title" className="text-lg font-black text-[#004457] dark:text-white">{t(selected.titleAr,selected.titleEn)}</h3><p className="text-xs text-slate-500 mt-1">{t('أدخل بيانات الطلب بدقة. لا ترسل كلمات مرور أو أرقام هوية أو بيانات ضريبية حساسة.','Enter the request details carefully. Do not submit passwords, identity numbers or sensitive tax data.')}</p></div><button type="button" onClick={()=>{setSelected(null);setSuccess(null);setError('')}} aria-label={t('إغلاق','Close')} className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"><X className="w-5 h-5"/></button></div>
    {success ? <div className="rounded-xl border border-emerald-200 bg-emerald-50 dark:bg-emerald-950/30 p-5 space-y-3"><CheckCircle2 className="w-8 h-8 text-emerald-600"/><h4 className="font-black text-emerald-800 dark:text-emerald-200">{t('تم إرسال الطلب للمراجعة','Request submitted for review')}</h4><p className="text-xs text-slate-600 dark:text-slate-300">{t('الرقم المرجعي:','Reference:')} <b className="font-mono">{success.number || success.id}</b></p><p className="text-xs text-slate-600 dark:text-slate-300">{t('الحالة: قيد المراجعة. لا يوجد دفع إلكتروني في هذه المرحلة.','Status: under review. Online payment is not enabled at this stage.')}</p><button type="button" onClick={()=>{setSelected(null);setSuccess(null)}} className="rounded-lg bg-[#004457] px-4 py-2 text-xs font-bold text-white">{t('العودة للخدمات','Back to services')}</button></div> : <form onSubmit={submit} className="space-y-4">
     <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">{selected.fields.map(field=><label key={field.key} className={`space-y-1.5 ${field.type==='textarea'?'sm:col-span-2':''}`}><span className="block text-xs font-bold text-slate-700 dark:text-slate-200">{t(field.labelAr,field.labelEn)} {field.required&&<span className="text-rose-500">*</span>}</span>{field.type==='textarea'?<textarea required={field.required} maxLength={field.maxLength} value={values[field.key]||''} onChange={e=>setValues(v=>({...v,[field.key]:e.target.value}))} rows={3} className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent px-3 py-2 text-sm"/>:field.type==='select'?<select required={field.required} value={values[field.key]||''} onChange={e=>setValues(v=>({...v,[field.key]:e.target.value}))} className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent px-3 py-2 text-sm">{field.options?.map(o=><option key={o.value} value={o.value}>{t(o.ar,o.en)}</option>)}</select>:<input required={field.required} maxLength={field.maxLength} value={values[field.key]||''} onChange={e=>setValues(v=>({...v,[field.key]:e.target.value}))} className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent px-3 py-2 text-sm"/>}</label>)}</div>
     {error&&<p role="alert" className="rounded-lg bg-rose-50 dark:bg-rose-950/30 p-3 text-xs font-bold text-rose-700 dark:text-rose-300">{error}</p>}
     <div className="flex flex-wrap justify-end gap-2 pt-2"><button type="button" onClick={()=>setSelected(null)} disabled={loading} className="rounded-lg border border-slate-300 dark:border-slate-700 px-4 py-2.5 text-xs font-bold">{t('إلغاء','Cancel')}</button><button type="submit" disabled={loading} className="inline-flex items-center gap-2 rounded-lg bg-gradient-to-r from-[#004457] to-[#00A896] px-5 py-2.5 text-xs font-black text-white disabled:opacity-60">{loading?<Loader2 className="h-4 w-4 animate-spin"/>:<Send className="h-4 w-4"/>}{t('إرسال الطلب','Submit request')}</button></div>
    </form>}
   </div>
  </div>}
 </section>;
};
