import React, { useEffect, useRef, useState } from 'react';
import { createStudioApi } from '../services/studioApi.mjs';

const api = createStudioApi();
type Workspace = { id: string; name: string; role: string };
type Store = { id: string; name: string; lifecycle: string; published: boolean; template_key: string };
type Template = { key: string; ar: string; en: string };
type Options = { countries: string[]; currencies: string[]; time_zones: string[] };

// Server-backed design drafts, deliberately separate from browser-only demo stores.
export function ServerStoreDrafts({ isAr }: { isAr: boolean }) {
  const t = (ar: string, en: string) => isAr ? ar : en;
  const [workspaces, setWorkspaces] = useState<Workspace[]>([]);
  const [wid, setWid] = useState('');
  const [stores, setStores] = useState<Store[]>([]);
  const [templates, setTemplates] = useState<Template[]>([]);
  const [options, setOptions] = useState<Options | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [workspaceName, setWorkspaceName] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [template, setTemplate] = useState('');
  const [country, setCountry] = useState('');
  const [currency, setCurrency] = useState('');
  const [zone, setZone] = useState('UTC');
  const [kind, setKind] = useState('physical');
  const [lang, setLang] = useState('ar');
  const [nextOffset, setNextOffset] = useState<number | null>(null);
  const attempt = useRef<{ payload: string; id: string } | null>(null);
  const pending = useRef(false);
  const version = useRef(0);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const [w, c, o] = await Promise.all([api.projectWorkspaces(), api.projectCatalog(), api.listStoreOptions()]);
        if (!active) return;
        setWorkspaces(w.workspaces || []); setWid(w.workspaces?.[0]?.id || '');
        setTemplates(c.templates || []); setTemplate(c.templates?.[0]?.key || '');
        setOptions(o); setCountry(o.countries?.includes('SA') ? 'SA' : (o.countries?.[0] || ''));
        setCurrency(o.currencies?.includes('SAR') ? 'SAR' : (o.currencies?.[0] || ''));
        setZone(o.time_zones?.includes('UTC') ? 'UTC' : (o.time_zones?.[0] || ''));
      } catch { if (active) setError(t('تعذر تحميل مساحات العمل من الخادم. تحقق من جلستك ثم أعد المحاولة.', 'Could not load workspaces from the server. Check your session and retry.')); }
      finally { if (active) setLoading(false); }
    })();
    return () => { active = false; version.current++; };
  }, []);

  async function loadStores(workspaceId: string, offset = 0) {
    const current = ++version.current;
    try {
      const result = await api.workspaceStores(workspaceId, offset ? { offset } : {});
      if (current !== version.current) return;
      setStores(previous => offset ? [...previous, ...(result.stores || [])] : (result.stores || []));
      setNextOffset(result.next_offset ?? null); setError('');
    } catch {
      if (current !== version.current) return;
      setStores([]); setNextOffset(null);
      setError(t('تعذر تحميل المتاجر من الخادم. لم تُعرض البيانات المحلية بدلاً منها.', 'Could not load server stores. Local data has not been substituted.'));
    }
  }
  useEffect(() => { setStores([]); setNextOffset(null); if (wid) void loadStores(wid); else version.current++; }, [wid]);

  async function createWorkspace(event: React.FormEvent) {
    event.preventDefault(); if (pending.current) return; pending.current = true; setBusy(true); setError(''); setNotice('');
    try {
      const result = await api.createProjectWorkspace({ name: workspaceName.trim(), display_name: displayName.trim() });
      const refreshed = await api.projectWorkspaces();
      setWorkspaces(refreshed.workspaces || []); setWid(result.workspace.id);
      setNotice(t('تم حفظ مساحة العمل على الخادم.', 'Workspace saved on the server.'));
    } catch { setError(t('تعذر إنشاء مساحة العمل. تحقق من البيانات والجلسة ثم أعد المحاولة.', 'Could not create the workspace. Check the details and session, then retry.')); }
    finally { pending.current = false; setBusy(false); }
  }
  async function createStore(event: React.FormEvent) {
    event.preventDefault(); if (pending.current) return;
    const body = { workspace_id: wid, name: name.trim(), description: description.trim(), template_key: template,
      store_setup: { kind, language: lang, country, currency, time_zone: zone } };
    const payload = JSON.stringify(body);
    if (!attempt.current || attempt.current.payload !== payload) attempt.current = { payload, id: crypto.randomUUID() };
    pending.current = true; setBusy(true); setError(''); setNotice('');
    try {
      await api.createWorkspaceStore({ ...body, attempt_id: attempt.current.id });
      attempt.current = null; setName(''); setDescription('');
      setNotice(t('حُفظ مشروع المتجر كمسودة خادمية. لم يُنشر متجر ولم يُحجز نطاق أو يُفعّل دفع.', 'Store project saved as a server draft. No store was published, domain reserved or payment activated.'));
      await loadStores(wid);
    } catch { setError(t('تعذر تأكيد حفظ المسودة. أعد المحاولة دون تغيير البيانات لتجنب التكرار.', 'Could not confirm the draft was saved. Retry without changing the details to avoid duplicates.')); }
    finally { pending.current = false; setBusy(false); }
  }
  const field = 'w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-slate-900';
  const writable = ['owner', 'admin', 'editor'].includes(workspaces.find(w => w.id === wid)?.role || '');
  return <section className="rounded-xl border border-blue-200 bg-blue-50 p-4 text-slate-900 space-y-4" aria-labelledby="server-stores-title">
    <h2 id="server-stores-title" className="font-bold text-lg">{t('مسودات مشاريع المتاجر الخادمية', 'Server-backed store project drafts')}</h2>
    <p className="text-sm">{t('هذه مشاريع تصميم محفوظة في حسابك، وليست متاجر منشورة أو مرتبطة بالمنتجات والطلبات التجارية. لا يشمل الحفظ حجز نطاق أو دفعاً.', 'These are design projects saved to your account, not published stores or connected commerce products and orders. Saving does not reserve a domain or activate payments.')}</p>
    {loading && <p role="status">{t('جارٍ التحميل…', 'Loading…')}</p>}
    {error && <p role="alert" className="text-red-800">{error}</p>}
    {notice && <p role="status" className="text-green-800">{notice}</p>}
    {!loading && options && !workspaces.length && <form onSubmit={createWorkspace} className="space-y-2">
      <p>{t('أنشئ مساحة عمل شخصية أولاً.', 'First create a personal workspace.')}</p>
      <label className="block">{t('اسم مساحة العمل', 'Workspace name')}<input className={field} required maxLength={100} value={workspaceName} onChange={e => setWorkspaceName(e.target.value)} /></label>
      <label className="block">{t('اسمك المعروض', 'Display name')}<input className={field} required maxLength={80} value={displayName} onChange={e => setDisplayName(e.target.value)} /></label>
      <button className="rounded-lg bg-[#0B2A43] px-4 py-2 text-white disabled:opacity-50" disabled={busy}>{t('حفظ مساحة العمل', 'Save workspace')}</button>
    </form>}
    {!!workspaces.length && <>
      <label className="block">{t('مساحة العمل', 'Workspace')}<select className={field} value={wid} onChange={e => setWid(e.target.value)}>{workspaces.map(w => <option key={w.id} value={w.id}>{w.name}</option>)}</select></label>
      {stores.length ? <ul className="space-y-2">{stores.map(s => <li key={s.id} className="rounded-lg bg-white p-3"><strong>{s.name}</strong><span className="block text-sm">{t('مسودة غير منشورة', 'Unpublished draft')} · {s.template_key}</span></li>)}</ul> : <p>{t('لا توجد مسودات محمّلة في مساحة العمل هذه.', 'No loaded drafts in this workspace.')}</p>}
      {nextOffset !== null && <button type="button" onClick={() => void loadStores(wid, nextOffset)} className="underline">{t('تحميل المزيد', 'Load more')}</button>}
      {writable && options && templates.length > 0 && <form onSubmit={createStore} className="grid gap-3 sm:grid-cols-2">
        <label>{t('اسم مشروع المتجر', 'Store project name')}<input className={field} required maxLength={120} value={name} onChange={e => setName(e.target.value)} /></label>
        <label>{t('وصف اختياري', 'Optional description')}<input className={field} maxLength={1000} value={description} onChange={e => setDescription(e.target.value)} /></label>
        <label>{t('القالب', 'Template')}<select className={field} value={template} onChange={e => setTemplate(e.target.value)}>{templates.map(x => <option key={x.key} value={x.key}>{isAr ? x.ar : x.en}</option>)}</select></label>
        <label>{t('نوع المنتجات', 'Product type')}<select className={field} value={kind} onChange={e => setKind(e.target.value)}><option value="physical">{t('مادية', 'Physical')}</option><option value="digital">{t('رقمية', 'Digital')}</option><option value="mixed">{t('مختلطة', 'Mixed')}</option></select></label>
        <label>{t('اللغة', 'Language')}<select className={field} value={lang} onChange={e => setLang(e.target.value)}><option value="ar">العربية</option><option value="en">English</option></select></label>
        <label>{t('البلد', 'Country')}<select className={field} value={country} onChange={e => setCountry(e.target.value)}>{options.countries.map(x => <option key={x}>{x}</option>)}</select></label>
        <label>{t('العملة', 'Currency')}<select className={field} value={currency} onChange={e => setCurrency(e.target.value)}>{options.currencies.map(x => <option key={x}>{x}</option>)}</select></label>
        <label>{t('المنطقة الزمنية', 'Time zone')}<select className={field} value={zone} onChange={e => setZone(e.target.value)}>{options.time_zones.map(x => <option key={x}>{x}</option>)}</select></label>
        <button disabled={busy || !wid || !name.trim() || !country || !currency || !zone} className="rounded-lg bg-[#0B2A43] px-4 py-2 text-white disabled:opacity-50 sm:col-span-2">{t('حفظ مسودة على الخادم', 'Save server draft')}</button>
      </form>}
    </>}
  </section>;
}
