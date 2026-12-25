import React, { useEffect, useState } from 'react';
import { AlertTriangle, Bell, CheckCircle2, ClipboardList, RefreshCw, Send, Sparkles, Ticket, WalletCards } from 'lucide-react';
import { useApp } from '../context/AppContext.tsx';
import { createStudioApi } from '../services/studioApi.mjs';

const api = createStudioApi();
type Section = 'analytics' | 'services' | 'formation' | 'support' | 'notifications' | 'wallet';
type Overview = { stores: number; products: number; orders: number; customers: number; sales: { total_minor: number; currency: string | null } };
const labels: Record<Section, { ar: string; en: string; icon: React.ElementType }> = {
  analytics: { ar: 'التحليلات', en: 'Analytics', icon: ClipboardList }, services: { ar: 'طلبات الخدمات', en: 'Services', icon: Send },
  formation: { ar: 'تأسيس الشركات', en: 'Company formation', icon: ClipboardList }, support: { ar: 'الدعم والتذاكر', en: 'Support', icon: Ticket },
  notifications: { ar: 'الإشعارات', en: 'Notifications', icon: Bell }, wallet: { ar: 'المحفظة والأرصدة', en: 'Wallet', icon: WalletCards },
};

export const OperationsView: React.FC<{ section: Section }> = ({ section }) => {
  const { language, activeStoreId } = useApp();
  const isAr = language === 'ar';
  const [overview, setOverview] = useState<Overview | null>(null);
  const [rows, setRows] = useState<any[]>([]);
  const [wallet, setWallet] = useState<any>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [serviceKey, setServiceKey] = useState('');
  const [companyName, setCompanyName] = useState('');
  const [ticketSubject, setTicketSubject] = useState('');

  const load = async () => {
    setBusy(true); setError('');
    try {
      if (section === 'analytics') setOverview((await api.getAnalyticsOverview(activeStoreId || undefined)).overview || null);
      else if (section === 'wallet') setWallet((await api.getWallet('USD', true)) || null);
      else if (section === 'services') setRows((await api.listServiceRequests()).requests || []);
      else if (section === 'formation') setRows((await api.listFormationCases()).cases || []);
      else if (section === 'support') setRows((await api.listOperationalSupportTickets()).tickets || []);
      else if (section === 'notifications') setRows((await api.listNotifications()).notifications || []);
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'operation_load_failed'); }
    finally { setBusy(false); }
  };
  useEffect(() => { load().catch(() => setError('operation_load_failed')); }, [section]);

  const create = async (event: React.FormEvent) => {
    event.preventDefault(); setBusy(true); setError('');
    try {
      if (section === 'services' && serviceKey.trim()) await api.createServiceRequest({ service_key: serviceKey.trim(), payload: {} });
      if (section === 'formation' && companyName.trim()) await api.createFormationCase({ company_name: companyName.trim(), jurisdiction: 'US', entity_type: 'LLC' });
      if (section === 'support' && ticketSubject.trim()) await api.createSupportTicket({ subject: ticketSubject.trim(), category: 'general', priority: 'medium' });
      setServiceKey(''); setCompanyName(''); setTicketSubject(''); await load();
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'operation_create_failed'); setBusy(false); }
  };

  const title = labels[section][isAr ? 'ar' : 'en'];
  const Icon = labels[section].icon;
  return <div dir={isAr ? 'rtl' : 'ltr'} className="space-y-5">
    <div className="flex items-center justify-between gap-3"><div><div className="text-xs font-bold text-[#A07D32]">{isAr ? 'بيانات فعلية من قاعدة قبس' : 'Live QABS database data'}</div><h2 className="text-2xl font-black text-[#004457] dark:text-white flex items-center gap-2"><Icon size={23} />{title}</h2></div><button type="button" onClick={load} disabled={busy} className="rounded-xl border border-slate-300 bg-white p-2" aria-label={isAr ? 'تحديث' : 'Refresh'}><RefreshCw size={16} className={busy ? 'animate-spin' : ''} /></button></div>
    {error && <div className="flex items-center gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900"><AlertTriangle size={16} />{error}</div>}
    {section === 'analytics' && <div className="grid grid-cols-2 gap-3 md:grid-cols-4">{[['stores', isAr ? 'المتاجر' : 'Stores'], ['products', isAr ? 'المنتجات' : 'Products'], ['orders', isAr ? 'الطلبات' : 'Orders'], ['customers', isAr ? 'العملاء' : 'Customers']].map(([key, label]) => <div key={key} className="rounded-2xl border border-slate-200 bg-white p-5"><div className="text-xs text-slate-500">{label}</div><div className="mt-2 text-3xl font-black text-[#004457]">{overview?.[key as keyof Overview] as number ?? '—'}</div></div>)}<div className="col-span-2 rounded-2xl border border-slate-200 bg-white p-5 md:col-span-4"><div className="text-xs text-slate-500">{isAr ? 'المبيعات المحصلة' : 'Collected sales'}</div><div className="mt-2 text-3xl font-black text-[#004457]">{overview ? (overview.sales.total_minor / 100).toFixed(2) : '—'} {overview?.sales.currency || 'USD'}</div></div></div>}
    {section === 'wallet' && <div className="space-y-4"><div className="rounded-2xl border border-slate-200 bg-white p-6"><div className="flex items-center gap-2 text-sm font-bold"><Sparkles size={18} className="text-[#A07D32]" />{isAr ? 'الرصيد المحفوظ' : 'Saved balance'}</div><div className="mt-3 text-4xl font-black text-[#004457]">{wallet?.wallet ? `${(wallet.wallet.balance_minor / 100).toFixed(2)} ${wallet.wallet.currency}` : (isAr ? 'لا توجد محفظة بعد' : 'No wallet yet')}</div></div>{(wallet?.ledger || []).map((item: any) => <div key={item.id} className="flex items-center justify-between rounded-xl border border-slate-200 bg-white p-4 text-sm"><span>{item.reason}</span><strong className={item.direction === 'credit' ? 'text-emerald-700' : 'text-red-700'}>{item.direction === 'credit' ? '+' : '-'}{(item.amount_minor / 100).toFixed(2)}</strong></div>)}</div>}
    {['services', 'formation', 'support'].includes(section) && <form onSubmit={create} className="flex flex-wrap gap-2 rounded-2xl border border-slate-200 bg-white p-4">{section === 'services' && <input value={serviceKey} onChange={event => setServiceKey(event.target.value)} placeholder={isAr ? 'مفتاح الخدمة، مثل company.formation' : 'Service key, e.g. company.formation'} className="min-w-[240px] flex-1 rounded-xl border p-3 text-xs" />}{section === 'formation' && <input value={companyName} onChange={event => setCompanyName(event.target.value)} placeholder={isAr ? 'اسم الشركة' : 'Company name'} className="min-w-[240px] flex-1 rounded-xl border p-3 text-xs" />}{section === 'support' && <input value={ticketSubject} onChange={event => setTicketSubject(event.target.value)} placeholder={isAr ? 'موضوع التذكرة' : 'Ticket subject'} className="min-w-[240px] flex-1 rounded-xl border p-3 text-xs" />}<button disabled={busy} className="rounded-xl bg-[#004457] px-4 py-3 text-xs font-bold text-white"><Send size={14} className="inline" /> {isAr ? 'إنشاء' : 'Create'}</button></form>}
    {section === 'notifications' && rows.length === 0 && <Empty isAr={isAr} text={isAr ? 'لا توجد إشعارات' : 'No notifications'} />}
    {section !== 'analytics' && section !== 'wallet' && section !== 'notifications' && rows.length === 0 && <Empty isAr={isAr} text={isAr ? 'لا توجد سجلات محفوظة بعد' : 'No saved records yet'} />}
    {rows.map(item => <div key={item.id} className="rounded-2xl border border-slate-200 bg-white p-4"><div className="flex items-start justify-between gap-3"><div><div className="font-black text-[#004457]">{item.subject || item.company_name || item.service_key || item.title || item.ticket_number}</div><div className="mt-1 text-xs text-slate-500">{item.status || item.kind || item.category || item.created_at}</div>{item.body && <p className="mt-2 text-sm text-slate-600">{item.body}</p>}</div>{section === 'notifications' && !item.read_at && <button type="button" onClick={async () => { await api.markNotificationRead(item.id); await load(); }} className="rounded-xl border border-slate-300 px-3 py-2 text-xs font-bold">{isAr ? 'تمت القراءة' : 'Mark read'}</button>}</div></div>)}
  </div>;
};
const Empty: React.FC<{ isAr: boolean; text: string }> = ({ text }) => <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center text-sm text-slate-500"><CheckCircle2 className="mx-auto mb-3 text-slate-300" />{text}</div>;
