import React, { useRef, useState } from 'react';
import { createStudioApi } from '../services/studioApi.mjs';

type Project = {id:string; name:string; status:string; project_revision:number; link_revision:number; link_status:string|null; store_id:string|null; link_verified:boolean};
type Store = {id:string; name:string; slug:string; status:string};
type Snapshot = {projects:Project[]; stores:Store[]; commerce_state:string; commerce_simulated:boolean};
type Action = {project:Project; action:'link'|'unlink'};

// This associates existing records only. Authentication, ownership and revisions
// are verified again by the service; no UI flag grants store access.
export function StoreLinksPanel({isAr}:{isAr:boolean}) {
  const tr=(ar:string,en:string)=>isAr?ar:en;
  const [api]=useState(()=>createStudioApi());
  const [open,setOpen]=useState(false);const [snapshot,setSnapshot]=useState<Snapshot|null>(null);
  const [loading,setLoading]=useState(false);const [busy,setBusy]=useState(false);
  const [action,setAction]=useState<Action|null>(null);const [storeId,setStoreId]=useState('');const [confirmed,setConfirmed]=useState(false);
  const [error,setError]=useState('');const [notice,setNotice]=useState('');
  const generation=useRef(0);const pending=useRef(false);
  const eligible=snapshot?.commerce_state==='verified_session' && snapshot.commerce_simulated===false;
  async function load() {
    const current=++generation.current;setLoading(true);setSnapshot(null);setAction(null);setStoreId('');setConfirmed(false);setError('');
    try {
      const data=await api.storeWorkspaceLinks();if(current!==generation.current)return;
      if(!Array.isArray(data?.projects)||!Array.isArray(data?.stores)||typeof data.commerce_state!=='string'||typeof data.commerce_simulated!=='boolean')throw Error('invalid_response');
      setSnapshot(data);
    } catch {if(current===generation.current)setError(tr('تعذر تحميل حالة الربط. قد لا تكون الخدمة مفعّلة؛ تحقق من الجلسة وحاول لاحقاً.','Could not load linking status. The service may not be enabled; check your session and try later.'));}
    finally {if(current===generation.current)setLoading(false);}
  }
  function close(){generation.current++;setOpen(false);setSnapshot(null);setAction(null);setError('');setNotice('');setLoading(false);}
  async function save(e:React.FormEvent){
    e.preventDefault();if(pending.current||!action||!eligible||!confirmed)return;
    const p=action.project;const sid=action.action==='unlink'?p.store_id:storeId;
    if(!sid||!snapshot?.stores.some(s=>s.id===sid&&s.status!=='suspended')||!Number.isSafeInteger(p.project_revision)||!Number.isSafeInteger(p.link_revision)||p.link_revision<0)return;
    if(action.action==='unlink'&&(p.link_verified!==true||p.link_status!=='linked'))return;
    pending.current=true;setBusy(true);setNotice('');setError('');
    try {
      await api.changeStoreWorkspaceLink(p.id,action.action,{store_id:sid,project_revision:p.project_revision,link_revision:p.link_revision,confirm:true});
      setNotice(action.action==='link'?tr('حُفظ الربط فقط. لم يُنشر متجر أو تُنقل بيانات أو يُفعّل دفع.','Association saved only. No store was published, data copied or payment activated.'):tr('أُلغي الربط فقط. لم يُحذف المتجر أو المشروع.','Association removed only. Neither store nor project was deleted.'));
      await load();
    }catch(err:any){setSnapshot(null);setAction(null);setError(err?.status===409?tr('تغير المشروع أو الربط. حدّث الحالة وراجعها قبل المحاولة مجدداً.','The project or association changed. Refresh and review before retrying.'):tr('تعذر تأكيد الربط. حدّث الحالة وتحقق من الجلسة والملكية قبل إعادة المحاولة.','Could not confirm the association. Refresh and verify the session and ownership before retrying.'));}
    finally {pending.current=false;setBusy(false);}
  }
  return <section className="rounded-lg border border-slate-300 bg-white p-3" aria-label={tr('ربط مشاريع المتاجر','Store project associations')}>
    <h3 className="font-bold">{tr('ربط مشروع بمتجر قائم','Associate a project with an existing store')}</h3>
    <p className="text-sm text-slate-600">{tr('الربط لا يدمج الحسابات أو ينسخ المنتجات أو ينشر التصميم. يلزم تحقق خادم المتاجر من ملكية المتجر وجلسة التجارة المستقلة.','Association does not merge accounts, copy products or publish the design. The commerce server must verify store ownership using its separate session.')}</p>
    <button type="button" disabled={busy||loading} className="mt-2 rounded border px-3 py-1 disabled:opacity-50" onClick={()=>{if(open)close();else{setOpen(true);setNotice('');void load();}}}>{open?tr('إغلاق الربط','Close associations'):tr('عرض حالة الربط','View association status')}</button>
    {open&&<div className="mt-3 space-y-3">
      {loading&&<p role="status">{tr('جارٍ تحميل حالة الربط…','Loading association status…')}</p>}
      {error&&<p role="alert" className="text-red-700">{error}</p>}{notice&&<p role="status" className="text-green-700">{notice}</p>}
      {!loading&&<button type="button" disabled={busy} onClick={()=>{setNotice('');void load();}} className="rounded border px-3 py-1 text-sm">{tr('تحديث حالة الربط','Refresh association status')}</button>}
      {snapshot&&<>
        {snapshot.commerce_simulated ? <p className="rounded bg-amber-100 p-2 text-sm">{tr('بيانات التجارة محاكاة فقط؛ الربط معطل هنا ولا تثبت الملكية الحقيقية.','Commerce data is simulated; association is disabled here and real ownership is not established.')}</p> : snapshot.commerce_state!=='verified_session' ? <p className="rounded bg-amber-100 p-2 text-sm">{snapshot.commerce_state==='sign_in_required'?tr('يلزم تسجيل دخول منفصل لنظام التجارة والتحقق من الملكية قبل الربط.','A separate commerce sign-in and ownership verification are required before association.'):tr('تكامل التجارة غير متاح أو غير مهيأ حالياً؛ لا يمكن تأكيد الملكية.','Commerce integration is unavailable or not configured; ownership cannot be confirmed.')}</p>:<p className="text-sm">{tr('يعرض الخادم المتاجر التي سمح بها حساب التجارة الحالي.','The server lists stores allowed by the current commerce account.')}</p>}
        <p className="text-xs text-slate-600">{tr('تعرض القائمة حتى 100 مشروع في نطاق المالك.','The list shows up to 100 owner-scoped projects.')}</p>
        {snapshot.projects.length===0?<p className="text-sm">{tr('لا توجد مشاريع مملوكة محمّلة.','No owned projects loaded.')}</p>:<ul className="space-y-2">{snapshot.projects.map(p=><li key={p.id} className="rounded border p-2">
          <strong>{p.name}</strong><p className="text-sm">{p.link_status==='linked'?p.link_verified&&eligible?tr('يوجد ربط وتحققت ملكية المتجر في الجلسة الحالية.','Associated store ownership verified for the current session.'):tr('يوجد ربط محفوظ لكن ملكية المتجر لم تتحقق في هذه الجلسة.','An association is saved, but store ownership is not verified in this session.'):tr('لا يوجد ربط نشط.','No active association.')}</p>
          {eligible&&p.status==='active'&&p.link_status!=='linked'&&<button type="button" disabled={busy} className="mt-2 rounded border px-3 py-1 text-sm" onClick={()=>{setAction({project:p,action:'link'});setStoreId('');setConfirmed(false);setError('');setNotice('');}}>{tr('اختيار متجر قائم','Select existing store')}</button>}
          {eligible&&p.link_status==='linked'&&p.link_verified&&<button type="button" disabled={busy} className="mt-2 rounded border px-3 py-1 text-sm" onClick={()=>{setAction({project:p,action:'unlink'});setStoreId('');setConfirmed(false);setError('');setNotice('');}}>{tr('إلغاء الربط','Remove association')}</button>}
        </li>)}</ul>}
        {action&&eligible&&<form onSubmit={save} className="space-y-2 rounded border border-amber-300 bg-amber-50 p-3">
          <p className="font-semibold">{action.action==='link'?tr('ربط المشروع:','Associate project:'):tr('إلغاء ربط المشروع:','Remove association for project:')} {action.project.name}</p>
          {action.action==='link'&&<label className="block text-sm">{tr('المتجر القائم المملوك','Owned existing store')}<select required value={storeId} onChange={e=>{setStoreId(e.target.value);setConfirmed(false);}} disabled={busy} className="mt-1 block w-full rounded border border-slate-400 p-2"><option value="">{tr('اختر متجراً','Choose a store')}</option>{snapshot.stores.filter(s=>s.status!=='suspended').map(s=><option key={s.id} value={s.id}>{s.name} · {s.slug}</option>)}</select></label>}
          <label className="flex gap-2 text-sm"><input type="checkbox" checked={confirmed} onChange={e=>setConfirmed(e.target.checked)} disabled={busy}/>{action.action==='link'?tr('أؤكد ربط المشروع بهذا المتجر فقط دون نشر أو دفع أو نسخ بيانات.','I confirm only this association, without publication, payment or data copying.'):tr('أؤكد إلغاء الربط فقط دون حذف المتجر أو المشروع.','I confirm removing the association only, without deleting the store or project.')}</label>
          <div className="flex gap-2"><button type="submit" disabled={busy||!confirmed||(action.action==='link'&&!storeId)} className="rounded bg-[#0B2A43] px-3 py-2 text-sm text-white disabled:opacity-50">{tr('تأكيد','Confirm')}</button><button type="button" disabled={busy} onClick={()=>setAction(null)} className="rounded border px-3 py-2 text-sm">{tr('إلغاء','Cancel')}</button></div>
        </form>}
      </>}
    </div>}
  </section>;
}
