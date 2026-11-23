import React, {useState} from 'react';
import {createStudioApi} from '../services/studioApi.mjs';

// Recording a delivery does not itself perform outside work or send email.
export function ServiceDeliveryEditor({isAr,requestId,revision,onSaved,onCancel}:{isAr:boolean;requestId:string;revision:number;onSaved:()=>void;onCancel:()=>void}) {
  const [api]=useState(()=>createStudioApi());const [delivery,setDelivery]=useState('');
  const [confirmed,setConfirmed]=useState(false);const [busy,setBusy]=useState(false);const [error,setError]=useState('');
  const t=(ar:string,en:string)=>isAr?ar:en;
  async function submit(e:React.FormEvent){
    e.preventDefault();if(busy||!delivery.trim()||!confirmed)return;setBusy(true);setError('');
    try{await api.deliverServiceRequest(requestId,revision,delivery.trim());onSaved();}
    catch(err:any){setError(err?.status===409?t('تغير الطلب. حدّث القائمة ثم حاول مجدداً.','The request changed. Refresh the queue and retry.'):t('تعذر تسجيل التسليم. تحقق من الصلاحية والبيانات.','Could not record delivery. Check permission and inputs.'));}
    finally{setBusy(false);}
  }
  return <form onSubmit={submit} className="mt-3 space-y-2 rounded border border-slate-300 p-3">
    <h4 className="font-semibold">{t('تسجيل التسليم للعميل','Record delivery for customer')}</h4>
    <p className="text-sm">{t('صف ما سُلّم فعلياً فقط. لا تضع كلمات مرور أو بيانات حساسة؛ لا يُرسل إشعار تلقائياً من هذه الواجهة.','Describe only what was actually delivered. Do not include passwords or sensitive data; this interface does not automatically send a notification.')}</p>
    {error&&<p role="alert" className="text-red-700">{error}</p>}
    <fieldset disabled={busy} className="space-y-2">
      <label className="block text-sm">{t('تفاصيل التسليم','Delivery details')}<textarea required maxLength={6000} value={delivery} onChange={e=>setDelivery(e.target.value)} className="mt-1 block w-full rounded border p-2" /></label>
      <label className="flex gap-2 text-sm"><input type="checkbox" checked={confirmed} onChange={e=>setConfirmed(e.target.checked)}/>{t('تحققت من تنفيذ وتسليم المخرجات المذكورة.','I verified that the described deliverables have actually been completed and delivered.')}</label>
      <div className="flex gap-2"><button disabled={!delivery.trim()||!confirmed} className="rounded bg-slate-900 px-3 py-2 text-white disabled:opacity-50">{t('تسجيل التسليم','Record delivery')}</button><button type="button" onClick={onCancel} className="rounded border px-3 py-2">{t('إلغاء','Cancel')}</button></div>
    </fieldset>
  </form>;
}
