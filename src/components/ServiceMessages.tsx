import React, { useEffect, useRef, useState } from 'react';
import { createStudioApi } from '../services/studioApi.mjs';

type Message = {id: string; visibility: string; kind: string; body: string; created_at: string};

// The route decides access; the UI never grants staff rights. Owner view additionally
// excludes internal notes even when the same user also has a staff grant.
export function ServiceMessages({isAr, requestId, audience}: {isAr: boolean; requestId: string; audience: 'owner'|'staff'}) {
  const tr = (ar: string, en: string) => isAr ? ar : en;
  const [api] = useState(() => createStudioApi());
  const [messages, setMessages] = useState<Message[]>([]);
  const [body, setBody] = useState('');
  const [type, setType] = useState<'client'|'requirement'|'internal'>('client');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const pending = useRef(false);
  const generation = useRef(0);
  async function refresh() {
    const g = ++generation.current;
    setLoading(true); setReady(false); setError('');
    try {
      const response = await api.getServiceRequest(requestId);
      if (g !== generation.current) return;
      if (response?.request?.id !== requestId || (audience === 'owner' ? response.request.is_owner !== true : response.request.can_execute !== true)) throw new Error('permission_denied');
      const items = Array.isArray(response.messages) ? response.messages : [];
      setMessages(items.filter((m: Message) => m && typeof m.id === 'string' && typeof m.body === 'string' && ['client','internal'].includes(m.visibility) && (audience === 'staff' || m.visibility === 'client')));
      setReady(true);
    } catch {
      if (g === generation.current) { setMessages([]); setError(tr('تعذر تحميل المحادثة أو التحقق من الصلاحية.','Could not load the conversation or verify access.')); }
    } finally { if (g === generation.current) setLoading(false); }
  }
  useEffect(() => { void refresh(); return () => { generation.current++; }; }, [requestId, audience]);
  async function send(e: React.FormEvent) {
    e.preventDefault();
    const text = body.trim();
    if (pending.current || !ready || !text || text.length > 4000) return;
    pending.current = true; setBusy(true); setError(''); setNotice('');
    const payload = {body: text, visibility: audience === 'staff' && type === 'internal' ? 'internal' : 'client', kind: audience === 'staff' && type === 'requirement' ? 'requirement' : 'message'};
    try {
      await api.sendServiceMessage(requestId, payload);
      setBody(''); setNotice(tr('حُفظت الرسالة في الطلب؛ لا يُرسل إشعار تلقائياً.','Message saved to the request; no notification is automatically sent.'));
      await refresh();
    } catch {
      setReady(false);
      setError(tr('تعذر تأكيد الحفظ. حدّث المحادثة وتحقق قبل إعادة الإرسال لتجنب التكرار.','Could not confirm saving. Refresh the conversation and check before resending to avoid duplicates.'));
    } finally {pending.current = false; setBusy(false);}
  }
  return <section className="mt-3 rounded-lg border border-slate-300 bg-white p-3" aria-label={tr('محادثة الطلب','Request conversation')}>
    <h4 className="font-semibold">{tr('محادثة الطلب','Request conversation')}</h4>
    <p className="text-sm text-slate-600">{tr('لا تكتب كلمات مرور أو مفاتيح أو بيانات دفع أو وثائق هوية. لا يُرسل إشعار تلقائياً.','Do not include passwords, keys, payment details or identity documents. Notifications are not sent automatically.')}</p>
    {loading && <p role="status">{tr('جارٍ تحميل المحادثة…','Loading conversation…')}</p>}
    {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
    {notice && <p role="status" className="text-sm text-green-700">{notice}</p>}
    <button type="button" disabled={loading || busy} onClick={() => {setNotice(''); void refresh();}} className="mt-2 rounded border px-3 py-1 text-sm disabled:opacity-50">{tr('تحديث المحادثة','Refresh conversation')}</button>
    {ready && <>{messages.length ? <ol className="mt-3 space-y-2">{messages.map(m => <li key={m.id} className="rounded border border-slate-200 p-2 text-sm"><span className="font-semibold">{m.visibility === 'internal' ? tr('ملاحظة داخلية للفريق','Internal team note') : m.kind === 'requirement' ? tr('طلب معلومات للعميل','Information requested from customer') : tr('رسالة في الطلب','Request message')}</span>{m.created_at && <time dateTime={m.created_at} className="ms-2 text-xs text-slate-500">{m.created_at}</time>}<p className="whitespace-pre-wrap break-words">{m.body}</p></li>)}</ol> : <p className="mt-2 text-sm">{tr('لا توجد رسائل بعد.','No messages yet.')}</p>}
    <form onSubmit={send} className="mt-3 space-y-2">
      {audience === 'staff' && <label className="block text-sm">{tr('نوع الرسالة','Message type')}<select value={type} onChange={e => setType(e.target.value as typeof type)} disabled={busy} className="mt-1 block w-full rounded border border-slate-400 p-2"><option value="client">{tr('رسالة ظاهرة للعميل','Message visible to customer')}</option><option value="requirement">{tr('طلب معلومات ظاهر للعميل','Information request visible to customer')}</option><option value="internal">{tr('ملاحظة داخلية للفريق فقط','Internal note for team only')}</option></select></label>}
      <label className="block text-sm">{tr('نص الرسالة','Message text')}<textarea value={body} onChange={e => setBody(e.target.value)} maxLength={4000} disabled={busy} className="mt-1 block w-full rounded border border-slate-400 p-2" /></label>
      <button type="submit" disabled={busy || !body.trim()} className="rounded bg-[#0B2A43] px-3 py-2 text-sm text-white disabled:opacity-50">{busy ? tr('جارٍ الحفظ…','Saving…') : tr('حفظ الرسالة في الطلب','Save message to request')}</button>
    </form></>}
  </section>;
}
