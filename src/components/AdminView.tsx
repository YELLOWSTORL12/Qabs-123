import React, { useEffect, useState } from 'react';
import { useApp } from '../context/AppContext.tsx';
import { SUBSCRIPTION_PLANS } from '../data/mockData.ts';
import { createStudioApi } from '../services/studioApi.mjs';
import {
  ShieldCheck,
  Store,
  FilePlus2,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  Palette,
  Users,
  CreditCard,
  Globe,
  LifeBuoy,
  BarChart3,
  History,
  Database,
  Plus,
  Eye
} from 'lucide-react';

type AdminReviewStore = {
  id: string;
  owner_user_id?: string;
  name?: string;
  slug?: string;
  status?: string;
  review_note?: string | null;
  created_at?: string;
  updated_at?: string;
};

type ServerReviewAction = 'approve' | 'request_changes' | 'reject';

type ServerSupportTicket = {
  id: string;
  ticket_number?: string;
  subject?: string;
  category?: string;
  priority?: string;
  status?: string;
  user_id?: string;
  created_at?: string;
  updated_at?: string;
};

type ServerAuditEvent = {
  id: string;
  actor_user_id?: string | null;
  action?: string;
  resource_type?: string;
  resource_id?: string | null;
  outcome?: string;
  created_at?: string;
};

type CentralAdminTab =
  | 'all_stores'
  | 'creation_requests'
  | 'approvals'
  | 'templates'
  | 'clients'
  | 'subscriptions'
  | 'payments'
  | 'domains'
  | 'support'
  | 'reports'
  | 'audit_logs';

export const AdminView: React.FC = () => {
  const {
    language,
    user,
    setMode,
    stores,
    setActiveStoreId,
    approveStorePayment,
    verifyStoreDomain,
    storeTemplates,
    addStoreTemplate,
    products,
    orders,
    invoices
  } = useApp();

  const isAr = language === 'ar';
  const canAccessAdmin = ['super_admin', 'owner', 'admin'].includes(user.role);
  const [activeTab, setActiveTab] = useState<CentralAdminTab>('all_stores');
  const [feedbackNotes, setFeedbackNotes] = useState<Record<string, string>>({});
  const [serverReviewStores, setServerReviewStores] = useState<AdminReviewStore[] | null>(null);
  const [reviewQueueError, setReviewQueueError] = useState('');
  const [reviewBusyId, setReviewBusyId] = useState<string | null>(null);
  const [serverTickets, setServerTickets] = useState<ServerSupportTicket[] | null>(null);
  const [supportError, setSupportError] = useState('');
  const [supportBusyId, setSupportBusyId] = useState<string | null>(null);
  const [serverAuditEvents, setServerAuditEvents] = useState<ServerAuditEvent[] | null>(null);
  const [auditError, setAuditError] = useState('');

  useEffect(() => {
    if (!canAccessAdmin || !['approvals', 'creation_requests'].includes(activeTab)) return undefined;
    let cancelled = false;
    setReviewQueueError('');
    setServerReviewStores(null);
    createStudioApi()
      .listAdminStoreReviews()
      .then(payload => {
        if (!cancelled) setServerReviewStores(Array.isArray(payload?.stores) ? payload.stores : []);
      })
      .catch(error => {
        if (cancelled) return;
        setReviewQueueError(error?.message || (isAr ? 'تعذر تحميل قائمة المراجعة' : 'Review queue unavailable'));
        setServerReviewStores([]);
      });
    return () => { cancelled = true; };
  }, [activeTab, canAccessAdmin, isAr]);

  useEffect(() => {
    if (!canAccessAdmin || !['support', 'audit_logs'].includes(activeTab)) return undefined;
    let cancelled = false;
    if (activeTab === 'support') {
      setSupportError('');
      setServerTickets(null);
      createStudioApi()
        .listSupportTickets()
        .then(payload => {
          if (!cancelled) setServerTickets(Array.isArray(payload?.tickets) ? payload.tickets : []);
        })
        .catch(error => {
          if (cancelled) return;
          setSupportError(error?.message || (isAr ? 'تعذر تحميل تذاكر الدعم' : 'Support tickets unavailable'));
          setServerTickets([]);
        });
    } else {
      setAuditError('');
      setServerAuditEvents(null);
      createStudioApi()
        .listAdminAudit()
        .then(payload => {
          if (!cancelled) setServerAuditEvents(Array.isArray(payload?.events) ? payload.events : []);
        })
        .catch(error => {
          if (cancelled) return;
          setAuditError(error?.message || (isAr ? 'تعذر تحميل سجل العمليات' : 'Audit log unavailable'));
          setServerAuditEvents([]);
        });
    }
    return () => { cancelled = true; };
  }, [activeTab, canAccessAdmin, isAr]);

  const resolveServerTicket = async (ticketId: string) => {
    setSupportBusyId(ticketId);
    setSupportError('');
    try {
      const payload = await createStudioApi().updateSupportTicket(ticketId, { status: 'resolved' });
      const updated = payload?.ticket;
      if (updated) setServerTickets(current => (current || []).map(ticket => ticket.id === ticketId ? updated : ticket));
    } catch (error) {
      setSupportError(error instanceof Error ? error.message : (isAr ? 'تعذر تحديث التذكرة' : 'Could not update ticket'));
    } finally {
      setSupportBusyId(null);
    }
  };

  const reviewStores = (serverReviewStores === null ? stores : serverReviewStores.map(remote => {
    const local = stores.find(store => store.id === remote.id);
    const approvalStatus = remote.status === 'submitted'
      ? 'pending_review'
      : remote.status === 'approved' || remote.status === 'published'
      ? 'approved_published'
      : remote.status || local?.approvalStatus || 'pending_review';
    return {
      ...local,
      id: remote.id,
      name: remote.name || local?.name || remote.slug || remote.id,
      subdomain: remote.slug || local?.subdomain || '',
      ownerName: local?.ownerName || remote.owner_user_id || '-',
      activityAr: local?.activityAr || 'متجر مرتبط بالخدمة الخلفية',
      activityEn: local?.activityEn || 'Backend-backed store review',
      approvalStatus
    };
  })) as typeof stores;

  const submitServerReview = async (storeId: string, action: ServerReviewAction, note = '') => {
    if (serverReviewStores === null) {
      setReviewQueueError(isAr ? 'انتظر تحميل قائمة المراجعة من الخدمة الخلفية قبل تسجيل القرار' : 'Wait for the backend review queue before recording a decision');
      return;
    }
    setReviewBusyId(storeId);
    setReviewQueueError('');
    try {
      const payload = await createStudioApi().reviewStoreDraft(storeId, { action, note });
      const updated = payload?.store;
      if (updated) setServerReviewStores(current => (current || []).map(store => store.id === storeId ? updated : store));
    } catch (error) {
      setReviewQueueError(error instanceof Error ? error.message : (isAr ? 'تعذر حفظ قرار المراجعة' : 'Could not save review decision'));
    } finally {
      setReviewBusyId(null);
    }
  };

  // Add Template state
  const [tplNameAr, setTplNameAr] = useState('');
  const [tplCategoryAr, setTplCategoryAr] = useState('متاجر التجزئة والماركات');
  const [tplPrimary, setTplPrimary] = useState('#004457');
  const [tplAccent, setTplAccent] = useState('#C8A24A');

  const pendingCreationStores = stores.filter(
    s => s.approvalStatus === 'pending_review' || s.approvalStatus === 'draft' || s.approvalStatus === 'changes_requested'
  );
  const pendingPaymentStores = stores.filter(s => s.paymentApprovalStatus === 'pending_admin_approval');

  const adminSections: {
    id: CentralAdminTab;
    labelAr: string;
    labelEn: string;
    descAr: string;
    icon: React.ElementType;
    badge?: number;
  }[] = [
    { id: 'all_stores', labelAr: 'جميع المتاجر', labelEn: 'All Stores', descAr: 'عرض المتاجر وحالتها', icon: Store, badge: stores.length },
    { id: 'creation_requests', labelAr: 'طلبات الإنشاء', labelEn: 'Creation Requests', descAr: 'مراجعة المتاجر الجديدة', icon: FilePlus2, badge: pendingCreationStores.length },
    { id: 'approvals', labelAr: 'الموافقات', labelEn: 'Approvals', descAr: 'قبول أو رفض أو طلب تعديلات', icon: ShieldCheck, badge: reviewStores.filter(s => s.approvalStatus === 'pending_review').length },
    { id: 'templates', labelAr: 'القوالب', labelEn: 'Templates', descAr: 'إضافة وتعديل قوالب المتاجر', icon: Palette, badge: storeTemplates.length },
    { id: 'clients', labelAr: 'العملاء', labelEn: 'Clients', descAr: 'إدارة حسابات العملاء', icon: Users, badge: stores.length },
    { id: 'subscriptions', labelAr: 'الاشتراكات', labelEn: 'Subscriptions', descAr: 'الباقات والتجديدات', icon: CreditCard },
    { id: 'payments', labelAr: 'المدفوعات', labelEn: 'Payments', descAr: 'مراجعة وتفعيل بوابات الدفع', icon: CreditCard, badge: pendingPaymentStores.length },
    { id: 'domains', labelAr: 'النطاقات', labelEn: 'Domains', descAr: 'مراجعة وتأكيد النطاقات', icon: Globe },
    { id: 'support', labelAr: 'الدعم', labelEn: 'Support', descAr: 'تذاكر الدعم الفني', icon: LifeBuoy, badge: serverTickets?.filter(ticket => !['resolved', 'closed'].includes(ticket.status || '')).length },
    { id: 'reports', labelAr: 'التقارير', labelEn: 'Reports', descAr: 'إحصائيات المنصة', icon: BarChart3 },
    { id: 'audit_logs', labelAr: 'سجل العمليات', labelEn: 'Audit Logs', descAr: 'تتبع جميع التغييرات والنسخ الاحتياطي', icon: History, badge: serverAuditEvents?.length }
  ];

  const totalPlatformGMV = stores.reduce((acc, s) => acc + s.totalRevenue, 0);

  if (!canAccessAdmin) {
    return (
      <div className="max-w-2xl mx-auto px-4 py-16 text-center">
        <div className="rounded-2xl border border-amber-300 bg-amber-50 p-8 text-amber-900">
          <ShieldCheck className="w-10 h-10 mx-auto mb-3" />
          <h2 className="text-lg font-black">{isAr ? 'هذه لوحة معاينة الإدارة العليا فقط' : 'Super-admin demo preview only'}</h2>
          <p className="mt-2 text-sm">{isAr ? 'بدّل دور العرض التجريبي إلى الإدارة العليا للمتابعة. هذا ليس نظام صلاحيات إنتاجياً.' : 'Switch the demo preview role to super admin to continue. This is not production authorization.'}</p>
        </div>
      </div>
    );
  }

  return (
    <div className="qabs-admin-shell max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6">
      {/* Central Control Header */}
      <div className="qabs-admin-hero rounded-2xl bg-gradient-to-r from-[#03131D] via-[#004457] to-[#03131D] text-white p-6 border border-cyan-900 shadow-xl flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#C8A24A]/20 border border-[#C8A24A]/40 text-[#E5C158] text-xs font-black">
            <ShieldCheck className="w-4 h-4" />
            <span>
              {isAr
                ? '4. لوحة إدارة قبس المركزية (QABS Control Center)'
                : '4. QABS Central Control Center'}
            </span>
          </div>
          <h1 className="text-2xl font-black">
            {isAr
              ? 'الإدارة المركزية لجميع متاجر العملاء، الموافقات، بوابات الدفع، والقوالب'
              : 'Central Governance for All Client Stores, Approvals, Payments & Templates'}
          </h1>
          <p className="text-xs text-teal-100">
            {isAr
              ? 'اعتماد المتاجر متصل بالخدمة الخلفية؛ بعض أدوات الإدارة القديمة ما زالت تحتاج ربطاً قبل التشغيل الإنتاجي.'
              : 'Store approvals use the backend; some legacy admin tools still need backend wiring before production.'}
          </p>
        </div>

        <button
          type="button"
          disabled
          title={isAr ? 'النسخ الاحتياطي يتطلب خدمة تخزين معتمدة ولم يُفعّل بعد' : 'Backup requires an approved storage service and is not enabled yet'}
          className="px-4 py-2.5 rounded-xl bg-[#E5C158]/60 text-slate-700 font-black text-xs flex items-center gap-2 cursor-not-allowed self-start lg:self-center"
        >
          <Database className="w-4 h-4" />
          <span>{isAr ? 'النسخ الاحتياطي غير متاح بعد' : 'Backup not available yet'}</span>
        </button>
      </div>

      <section className="qabs-admin-kpis" aria-label={isAr ? 'ملخص مؤشرات الإدارة' : 'Admin KPI summary'}>
        <div className="qabs-admin-kpi">
          <span className="qabs-admin-kpi__label">{isAr ? 'إجمالي المتاجر' : 'Total stores'}</span>
          <strong className="qabs-admin-kpi__value">{stores.length.toLocaleString(isAr ? 'ar-SA' : 'en-US')}</strong>
          <span className="qabs-admin-kpi__trend">{isAr ? 'متاجر معزولة لكل عميل' : 'Isolated tenant stores'}</span>
        </div>
        <div className="qabs-admin-kpi">
          <span className="qabs-admin-kpi__label">{isAr ? 'بانتظار المراجعة' : 'Pending review'}</span>
          <strong className="qabs-admin-kpi__value">{reviewStores.filter(s => s.approvalStatus === 'pending_review').length.toLocaleString(isAr ? 'ar-SA' : 'en-US')}</strong>
          <span className="qabs-admin-kpi__trend qabs-admin-kpi__trend--attention">{isAr ? 'تحتاج قرار مراجع' : 'Needs reviewer decision'}</span>
        </div>
        <div className="qabs-admin-kpi">
          <span className="qabs-admin-kpi__label">{isAr ? 'عمليات المنصة' : 'Platform operations'}</span>
          <strong className="qabs-admin-kpi__value">{orders.length.toLocaleString(isAr ? 'ar-SA' : 'en-US')}</strong>
          <span className="qabs-admin-kpi__trend">{isAr ? 'طلبات معزولة عن المتاجر' : 'Tenant-isolated orders'}</span>
        </div>
        <div className="qabs-admin-kpi">
          <span className="qabs-admin-kpi__label">{isAr ? 'إيرادات المنصة المسجلة' : 'Recorded platform revenue'}</span>
          <strong className="qabs-admin-kpi__value">${totalPlatformGMV.toLocaleString(isAr ? 'ar-SA' : 'en-US')}</strong>
          <span className="qabs-admin-kpi__trend qabs-admin-kpi__trend--positive">{isAr ? 'من بيانات المتاجر الحالية' : 'From current store data'}</span>
        </div>
      </section>

      {/* Main Layout: 11-Section Sidebar + Active Admin Panel */}
      <div className="qabs-admin-layout grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Sidebar: 11 Required Admin Sections */}
        <aside className="lg:order-2 lg:col-span-3">
          <div className="bg-white dark:bg-[#071D2B] border border-slate-200 dark:border-slate-800 rounded-2xl p-3 space-y-1 shadow-sm">
            <div className="px-3 py-2 text-[11px] font-black text-slate-400 uppercase border-b border-slate-100 dark:border-slate-800 mb-1">
              {isAr ? 'أقسام لوحة قبس (11 قسماً)' : 'QABS Central Admin (11)'}
            </div>
            {adminSections.map(item => {
              const Icon = item.icon;
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  onClick={() => setActiveTab(item.id)}
                  className={`w-full text-right px-3 py-2.5 rounded-xl flex items-center justify-between transition-all cursor-pointer ${
                    isActive
                      ? 'bg-[#004457] text-white font-bold shadow-sm'
                      : 'text-slate-700 dark:text-slate-300 hover:bg-teal-50/60 dark:hover:bg-slate-800'
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <Icon className={`w-4 h-4 shrink-0 ${isActive ? 'text-[#E5C158]' : 'text-[#00A896]'}`} />
                    <div className="truncate">
                      <div className="text-xs font-bold leading-tight">{isAr ? item.labelAr : item.labelEn}</div>
                      <div className={`text-[10px] truncate ${isActive ? 'text-teal-200' : 'text-slate-400'}`}>
                        {item.descAr}
                      </div>
                    </div>
                  </div>
                  {item.badge !== undefined && (
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-black ${
                        isActive ? 'bg-white/20 text-white' : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      {item.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </aside>

        {/* Main Workspace (9 cols) */}
        <main className="lg:order-1 lg:col-span-9 space-y-6">
          {/* 1. ALL STORES (جميع المتاجر — عرض المتاجر وحالتها) */}
          {activeTab === 'all_stores' && (
            <div className="bg-white dark:bg-[#071D2B] border border-slate-200 dark:border-slate-800 rounded-2xl p-6 space-y-5">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-lg font-black text-[#004457] dark:text-white">
                    {isAr ? 'جميع متاجر العملاء المسجلة في المنصة' : 'All Client Stores on Platform'}
                  </h2>
                  <p className="text-xs text-slate-500">
                    {isAr
                      ? 'عرض حالة كل متجر، مالكه، عدد منتجاته المعزولة، وحالة اعتماده وبوابة الدفع'
                      : 'Overview of all tenant stores, owners, isolated product counts, and approval states'}
                  </p>
                </div>
                <span className="px-3 py-1 rounded-full bg-teal-50 text-[#004457] text-xs font-black">
                  {stores.length} {isAr ? 'متجر' : 'Stores'}
                </span>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-right text-xs">
                  <thead className="bg-slate-50 dark:bg-slate-900 text-slate-500 font-bold border-b border-slate-200 dark:border-slate-800">
                    <tr>
                      <th className="p-3.5">{isAr ? 'المتجر والنطاق' : 'Store & Subdomain'}</th>
                      <th className="p-3.5">{isAr ? 'المالك والنشاط' : 'Owner & Activity'}</th>
                      <th className="p-3.5">{isAr ? 'المنتجات / الطلبات' : 'Products / Orders'}</th>
                      <th className="p-3.5">{isAr ? 'حالة اعتماد المتجر' : 'Publication Approval'}</th>
                      <th className="p-3.5">{isAr ? 'بوابة الدفع' : 'Payment Status'}</th>
                      <th className="p-3.5">{isAr ? 'معاينة' : 'Inspect'}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {stores.map(st => {
                      const prodCount = products.filter(p => p.storeId === st.id).length;
                      const ordCount = orders.filter(o => o.storeId === st.id).length;
                      return (
                        <tr key={st.id} className="hover:bg-slate-50/60 dark:hover:bg-slate-900/40">
                          <td className="p-3.5">
                            <div className="font-black text-[#004457] dark:text-white">{st.name}</div>
                            <div className="font-mono text-[11px] text-[#00A896]">{st.subdomain}</div>
                          </td>
                          <td className="p-3.5">
                            <div className="font-bold">{st.ownerName || 'تاجر قبس'}</div>
                            <div className="text-[11px] text-slate-500">{isAr ? st.activityAr : st.activityEn}</div>
                          </td>
                          <td className="p-3.5 font-bold">
                            {prodCount} {isAr ? 'منتج' : 'prods'} / {ordCount} {isAr ? 'طلب' : 'orders'}
                          </td>
                          <td className="p-3.5">
                            <span
                              className={`px-2.5 py-1 rounded-full text-[10px] font-black ${
                                st.approvalStatus === 'approved_published'
                                  ? 'bg-emerald-100 text-emerald-800'
                                  : st.approvalStatus === 'pending_review'
                                  ? 'bg-amber-100 text-amber-800'
                                  : st.approvalStatus === 'changes_requested'
                                  ? 'bg-orange-100 text-orange-800'
                                  : 'bg-slate-100 text-slate-700'
                              }`}
                            >
                              {st.approvalStatus === 'approved_published'
                                ? isAr
                                  ? 'موافقة تجريبية — غير منشور'
                                  : 'Demo approved — not published'
                                : st.approvalStatus === 'pending_review'
                                ? isAr
                                  ? 'بانتظار الموافقة'
                                  : 'Pending Review'
                                : st.approvalStatus === 'changes_requested'
                                ? isAr
                                  ? 'مطلوب تعديلات'
                                  : 'Changes Requested'
                                : isAr
                                ? 'مسودة'
                                : 'Draft'}
                            </span>
                          </td>
                          <td className="p-3.5">
                            <span
                              className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                                st.paymentApprovalStatus === 'approved_active'
                                  ? 'bg-teal-100 text-teal-800'
                                  : 'bg-amber-100 text-amber-800'
                              }`}
                            >
                              {st.gatewayType} ({st.paymentApprovalStatus === 'demo_approved_not_connected' ? (isAr ? 'موافقة تجريبية — غير متصل' : 'Demo approved — disconnected') : isAr ? 'غير متصل — تجريبي' : 'Disconnected — demo'})
                            </span>
                          </td>
                          <td className="p-3.5">
                            <button
                              onClick={() => {
                                setActiveStoreId(st.id);
                                setMode('portal');
                              }}
                              className="px-3 py-1.5 rounded-xl bg-[#004457] text-white text-[11px] font-bold cursor-pointer flex items-center gap-1"
                            >
                              <Eye className="w-3 h-3" />
                              <span>{isAr ? 'فتح لوحة المتجر' : 'Open Store'}</span>
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* 2. CREATION REQUESTS (طلبات الإنشاء — مراجعة المتاجر الجديدة) */}
          {activeTab === 'creation_requests' && (
            <div className="bg-white dark:bg-[#071D2B] border border-slate-200 dark:border-slate-800 rounded-2xl p-6 space-y-4">
              <h2 className="text-lg font-black text-[#004457] dark:text-white">
                {isAr ? 'طلبات إنشاء المتاجر الجديدة' : 'New Store Creation Requests'}
              </h2>
              <div className="space-y-3">
                {stores.map(st => (
                  <div
                    key={st.id}
                    className="p-4 rounded-2xl border border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                  >
                    <div>
                      <div className="text-sm font-black text-[#004457] dark:text-white">
                        {st.name} ({st.subdomain})
                      </div>
                      <div className="text-xs text-slate-500">
                        {isAr ? 'المالك:' : 'Owner:'} {st.ownerName} ({st.ownerEmail}) •{' '}
                        {isAr ? 'تاريخ الإنشاء:' : 'Created:'} {st.createdAt}
                      </div>
                    </div>
                    <button
                      onClick={() => setActiveTab('approvals')}
                      className="px-4 py-2 rounded-xl bg-[#004457] text-white text-xs font-bold cursor-pointer"
                    >
                      {isAr ? 'الانتقال لاتخاذ قرار الاعتماد ←' : 'Go to Approval Decision →'}
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* 3. APPROVALS (الموافقات — قبول أو رفض أو طلب تعديلات — عدم نشر متجر قبل الاعتماد) */}
          {activeTab === 'approvals' && (
            <div className="bg-white dark:bg-[#071D2B] border border-slate-200 dark:border-slate-800 rounded-2xl p-6 space-y-5">
              <div>
                <h2 className="text-lg font-black text-[#004457] dark:text-white">
                  {isAr
                    ? 'بوابة الموافقات واعتماد نشر المتاجر (قبول / رفض / طلب تعديلات)'
                    : 'Store Publication Approvals (Approve / Request Changes / Reject)'}
                </h2>
                <p className="text-xs text-slate-500">
                  {serverReviewStores !== null
                    ? (isAr ? 'متصل بالخدمة الخلفية؛ القرار يسجل في قاعدة D1 بعد التحقق من صلاحية المراجع' : 'Connected to the backend; decisions are persisted to D1 after reviewer authorization')
                    : (isAr ? 'جاري تحميل قائمة المراجعة من الخدمة الخلفية' : 'Loading the review queue from the backend')}
                </p>
              </div>

              {reviewQueueError && <p className="rounded-xl bg-rose-50 text-rose-700 px-4 py-3 text-xs font-bold">{reviewQueueError}</p>}
              <div className="space-y-4">
                {serverReviewStores === null && (
                  <p className="rounded-xl bg-slate-100 px-4 py-3 text-xs font-bold text-slate-600">
                    {isAr ? 'جارٍ تحميل الطلبات من الخدمة الخلفية...' : 'Loading review requests from the backend...'}
                  </p>
                )}
                {serverReviewStores !== null && reviewStores.length === 0 && (
                  <p className="rounded-xl bg-slate-100 px-4 py-3 text-xs font-bold text-slate-600">
                    {isAr ? 'لا توجد طلبات مراجعة حالياً.' : 'No review requests are currently available.'}
                  </p>
                )}
                {reviewStores.map(st => (
                  <div
                    key={st.id}
                    className="p-5 rounded-2xl border-2 border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/50 space-y-4"
                  >
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <div>
                        <div className="flex items-center gap-2">
                          <h3 className="text-base font-black text-[#004457] dark:text-white">{st.name}</h3>
                          <span className="text-xs font-mono text-[#00A896]">{st.subdomain}</span>
                        </div>
                        <p className="text-xs text-slate-500">
                          {isAr ? st.activityAr : st.activityEn} • {st.ownerName}
                        </p>
                      </div>
                      <span
                        className={`px-3 py-1 rounded-full text-xs font-black ${
                          st.approvalStatus === 'approved_published'
                            ? 'bg-emerald-100 text-emerald-800'
                            : st.approvalStatus === 'pending_review'
                            ? 'bg-amber-100 text-amber-800'
                            : 'bg-slate-200 text-slate-700'
                        }`}
                      >
                        {st.approvalStatus}
                      </span>
                    </div>

                    <div className="flex flex-col sm:flex-row gap-3">
                      <input
                        type="text"
                        placeholder={
                          isAr
                            ? 'ملاحظات المراجعة أو التعديلات المطلوبة من العميل...'
                            : 'Admin feedback or required changes...'
                        }
                        value={feedbackNotes[st.id] || ''}
                        onChange={e => setFeedbackNotes({ ...feedbackNotes, [st.id]: e.target.value })}
                        className="flex-1 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2 text-xs"
                      />

                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          onClick={() => submitServerReview(st.id, 'approve')}
                          disabled={serverReviewStores === null || reviewBusyId === st.id}
                          className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-black flex items-center gap-1.5 cursor-pointer"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>{isAr ? 'اعتماد المتجر' : 'Approve Store'}</span>
                        </button>

                        <button
                          onClick={() =>
                            submitServerReview(
                              st.id,
                              'request_changes',
                              feedbackNotes[st.id] || 'يرجى استكمال صفحة سياسة الاسترجاع وصور المنتجات قبل النشر'
                            )
                          }
                          disabled={serverReviewStores === null || reviewBusyId === st.id}
                          className="px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-600 text-white text-xs font-black flex items-center gap-1.5 cursor-pointer"
                        >
                          <AlertTriangle className="w-3.5 h-3.5" />
                          <span>{isAr ? 'طلب تعديلات' : 'Request Changes'}</span>
                        </button>

                        <button
                          onClick={() =>
                            submitServerReview(st.id, 'reject', feedbackNotes[st.id] || 'مخالفة شروط المتاجر')
                          }
                          disabled={serverReviewStores === null || reviewBusyId === st.id}
                          className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-black flex items-center gap-1.5 cursor-pointer"
                        >
                          <XCircle className="w-3.5 h-3.5" />
                          <span>{isAr ? 'رفض' : 'Reject'}</span>
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* 4. TEMPLATES (القوالب — إضافة وتعديل قوالب المتاجر) */}
          {activeTab === 'templates' && (
            <div className="bg-white dark:bg-[#071D2B] border border-slate-200 dark:border-slate-800 rounded-2xl p-6 space-y-5">
              <h2 className="text-lg font-black text-[#004457] dark:text-white">
                {isAr ? 'إدارة قوالب المتاجر في QABS Studio' : 'Manage QABS Studio Store Templates'}
              </h2>

              <form
                onSubmit={e => {
                  e.preventDefault();
                  if (!tplNameAr.trim()) return;
                  addStoreTemplate({
                    nameAr: tplNameAr,
                    nameEn: tplNameAr,
                    categoryAr: tplCategoryAr,
                    categoryEn: tplCategoryAr,
                    theme: 'gold_executive',
                    primaryColor: tplPrimary,
                    accentColor: tplAccent,
                    fontFamily: 'Cairo',
                    previewImage:
                      'https://images.unsplash.com/photo-1441986300917-64674bd600d8?auto=format&fit=crop&w=600&q=80',
                    active: true
                  });
                  setTplNameAr('');
                }}
                className="grid grid-cols-1 sm:grid-cols-5 gap-3 p-4 rounded-2xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800"
              >
                <input
                  type="text"
                  required
                  placeholder={isAr ? 'اسم القالب الجديد *' : 'Template Name *'}
                  value={tplNameAr}
                  onChange={e => setTplNameAr(e.target.value)}
                  className="sm:col-span-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs"
                />
                <input
                  type="text"
                  placeholder={isAr ? 'النشاط' : 'Category'}
                  value={tplCategoryAr}
                  onChange={e => setTplCategoryAr(e.target.value)}
                  className="rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs"
                />
                <div className="flex items-center gap-2">
                  <input
                    type="color"
                    value={tplPrimary}
                    onChange={e => setTplPrimary(e.target.value)}
                    className="w-8 h-8 rounded cursor-pointer"
                  />
                  <input
                    type="color"
                    value={tplAccent}
                    onChange={e => setTplAccent(e.target.value)}
                    className="w-8 h-8 rounded cursor-pointer"
                  />
                </div>
                <button
                  type="submit"
                  className="rounded-xl bg-[#004457] text-white text-xs font-black py-2 px-4 cursor-pointer flex items-center justify-center gap-1"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>{isAr ? 'نشر القالب' : 'Publish Template'}</span>
                </button>
              </form>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                {storeTemplates.map(tpl => (
                  <div
                    key={tpl.id}
                    className="p-3 rounded-2xl border border-slate-200 dark:border-slate-800 space-y-2"
                  >
                    <img src={tpl.previewImage} alt="" className="w-full h-28 object-cover rounded-xl" />
                    <div className="text-xs font-black text-[#004457] dark:text-white">
                      {isAr ? tpl.nameAr : tpl.nameEn}
                    </div>
                    <div className="text-[11px] text-slate-500">{isAr ? tpl.categoryAr : tpl.categoryEn}</div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* 5. CLIENTS (العملاء — إدارة حسابات العملاء ومالكي المتاجر) */}
          {activeTab === 'clients' && (
            <div className="bg-white dark:bg-[#071D2B] border border-slate-200 dark:border-slate-800 rounded-2xl p-6 space-y-4">
              <h2 className="text-lg font-black text-[#004457] dark:text-white">
                {isAr ? 'إدارة حسابات العملاء ومالكي المتاجر' : 'Merchant Accounts & Store Owners'}
              </h2>
              <div className="space-y-3">
                {stores.map(st => (
                  <div
                    key={st.id}
                    className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 flex items-center justify-between text-xs"
                  >
                    <div>
                      <div className="font-black text-[#004457] dark:text-white">{st.ownerName}</div>
                      <div className="text-slate-500">
                        {st.ownerEmail} • {isAr ? 'يدير متجر:' : 'Owns:'} {st.name}
                      </div>
                    </div>
                    <span className="px-3 py-1 rounded-full bg-teal-50 text-[#004457] font-bold">
                      {st.country} / {st.currency}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* 6. SUBSCRIPTIONS (الاشتراكات — الباقات والتجديدات) */}
          {activeTab === 'subscriptions' && (
            <div className="bg-white dark:bg-[#071D2B] border border-slate-200 dark:border-slate-800 rounded-2xl p-6 space-y-5">
              <h2 className="text-lg font-black text-[#004457] dark:text-white">
                {isAr ? 'إدارة باقات واشتراكات متاجر قبس' : 'QABS Store Subscription Plans & Renewals'}
              </h2>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                {SUBSCRIPTION_PLANS.map(pl => (
                  <div key={pl.id} className="p-4 rounded-2xl border border-slate-200 dark:border-slate-800 space-y-2">
                    <div className="text-sm font-black text-[#004457] dark:text-white">
                      {isAr ? pl.nameAr : pl.nameEn}
                    </div>
                    <div className="text-xl font-black text-[#00A896]">${pl.priceMonthly}/mo</div>
                    <p className="text-xs text-slate-500">{isAr ? pl.descriptionAr : pl.descriptionEn}</p>
                  </div>
                ))}
              </div>
              <div className="pt-4 border-t border-slate-100 dark:border-slate-800 space-y-2">
                <h3 className="text-xs font-black text-slate-500">
                  {isAr ? 'أحدث فواتير وتجديدات المتاجر:' : 'Recent Store Subscription Invoices:'}
                </h3>
                {invoices.map(inv => (
                  <div
                    key={inv.id}
                    className="p-3 rounded-xl bg-slate-50 dark:bg-slate-900 flex items-center justify-between text-xs"
                  >
                    <div>
                      <span className="font-mono font-bold">{inv.invoiceNumber}</span> — {inv.clientName}
                    </div>
                    <div className="font-black text-emerald-600">${inv.amount}</div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* 7. PAYMENTS (المدفوعات — مراجعة وتفعيل بوابات الدفع يدوياً) */}
          {activeTab === 'payments' && (
            <div className="bg-white dark:bg-[#071D2B] border border-slate-200 dark:border-slate-800 rounded-2xl p-6 space-y-5">
              <div>
                <h2 className="text-lg font-black text-[#004457] dark:text-white">
                  {isAr
                    ? 'مراجعة وتفعيل بوابات الدفع للمتاجر (التحقق اليدوي الإلزامي)'
                    : 'Manual Verification & Activation of Store Payment Gateways'}
                </h2>
                <p className="text-xs text-slate-500">
                  {isAr
                    ? 'قاعدة عدم تفعيل بوابة دفع تلقائيًا: تظل بوابات الدفع معلقة حتى تعتمدها إدارة قبس هنا'
                    : 'No automatic payment gateway activation: Admin must verify KYC and approve below'}
                </p>
              </div>

              <div className="space-y-3">
                {stores.map(st => (
                  <div
                    key={st.id}
                    className="p-4 rounded-2xl border border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                  >
                    <div>
                      <div className="text-sm font-black text-[#004457] dark:text-white">
                        {st.name} — <span className="text-[#00A896]">{st.gatewayType}</span>
                      </div>
                      <div className="text-xs text-slate-500">
                        {isAr ? 'حالة الطلب:' : 'Request status:'} {st.paymentApprovalStatus}
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        onClick={() => approveStorePayment(st.id, true)}
                        disabled={st.paymentApprovalStatus !== 'pending_admin_approval'}
                        className="px-4 py-2 rounded-xl bg-emerald-600 text-white text-xs font-black cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                      >
                        {isAr ? 'تسجيل موافقة تجريبية فقط' : 'Record Demo Approval Only'}
                      </button>
                      <button
                        onClick={() => approveStorePayment(st.id, false)}
                        disabled={st.paymentApprovalStatus !== 'pending_admin_approval'}
                        className="px-3 py-2 rounded-xl bg-rose-50 text-rose-700 border border-rose-200 text-xs font-bold cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                      >
                        {isAr ? 'إيقاف' : 'Suspend'}
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* 8. DOMAINS (النطاقات — مراجعة وتأكيد النطاقات) */}
          {activeTab === 'domains' && (
            <div className="bg-white dark:bg-[#071D2B] border border-slate-200 dark:border-slate-800 rounded-2xl p-6 space-y-4">
              <h2 className="text-lg font-black text-[#004457] dark:text-white">
                {isAr ? 'مراجعة وتأكيد النطاقات المستقلة للمتاجر (DNS & SSL)' : 'Verify Store Custom Domains'}
              </h2>
              <div className="space-y-3">
                {stores.map(st => (
                  <div
                    key={st.id}
                    className="p-4 rounded-2xl border border-slate-200 dark:border-slate-800 flex items-center justify-between text-xs"
                  >
                    <div>
                      <div className="font-black text-[#004457] dark:text-white">{st.name}</div>
                      <div className="font-mono text-slate-500">
                        {st.customDomain || st.subdomain}
                      </div>
                    </div>
                    <button
                      onClick={() => verifyStoreDomain(st.id)}
                      disabled
                      title={isAr ? 'يتطلب فحصاً لدى مزود النطاق' : 'Requires provider-side verification'}
                      className={`px-4 py-2 rounded-xl font-black cursor-not-allowed opacity-60 ${
                        st.domainVerified
                          ? 'bg-emerald-100 text-emerald-800'
                          : 'bg-[#004457] text-white'
                      }`}
                    >
                      {st.domainVerified
                        ? isAr
                          ? 'حالة محفوظة محلياً — غير متحقق'
                          : 'Local state — not verified'
                        : isAr
                        ? 'فحص DNS غير متاح محلياً'
                        : 'DNS check unavailable offline'}
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* 9. SUPPORT (الدعم — تذاكر الدعم الفني) */}
          {activeTab === 'support' && (
            <div className="bg-white dark:bg-[#071D2B] border border-slate-200 dark:border-slate-800 rounded-2xl p-6 space-y-4">
              <h2 className="text-lg font-black text-[#004457] dark:text-white">
                {isAr ? 'تذاكر الدعم الفني للمتاجر' : 'Stores Technical Support Tickets'}
              </h2>
              {supportError && <p className="rounded-xl bg-red-50 text-red-700 px-4 py-3 text-xs font-bold">{supportError}</p>}
              {serverTickets === null ? (
                <p className="text-sm text-slate-500">{isAr ? 'جارٍ تحميل التذاكر من الخدمة الخلفية…' : 'Loading tickets from the backend…'}</p>
              ) : serverTickets.length === 0 ? (
                <p className="text-sm text-slate-500">{isAr ? 'لا توجد تذاكر دعم متاحة.' : 'No support tickets available.'}</p>
              ) : (
                <div className="space-y-3">
                  {serverTickets.map(ticket => {
                    const resolved = ['resolved', 'closed'].includes(ticket.status || '');
                    return (
                      <div
                        key={ticket.id}
                        className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 flex items-center justify-between gap-4 text-xs"
                      >
                        <div>
                          <div className="font-black text-[#004457] dark:text-white">
                            {ticket.ticket_number || ticket.id} — {ticket.subject || (isAr ? 'بدون عنوان' : 'Untitled')}
                          </div>
                          <div className="text-slate-500">
                            {ticket.category || (isAr ? 'دعم عام' : 'General support')} • {ticket.updated_at || ticket.created_at || '-'}
                          </div>
                        </div>
                        {resolved ? (
                          <span className="px-2.5 py-1 rounded-full bg-slate-100 text-slate-600 font-bold">
                            {isAr ? 'تم الحل' : 'Resolved'}
                          </span>
                        ) : (
                          <button
                            type="button"
                            disabled={supportBusyId === ticket.id}
                            onClick={() => resolveServerTicket(ticket.id)}
                            className="px-3 py-1.5 rounded-xl bg-emerald-600 text-white font-bold disabled:opacity-50 disabled:cursor-not-allowed"
                          >
                            {supportBusyId === ticket.id ? (isAr ? 'جارٍ الحفظ…' : 'Saving…') : (isAr ? 'إغلاق وحل التذكرة' : 'Resolve')}
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* 10. REPORTS (التقارير — إحصائيات المنصة) */}
          {activeTab === 'reports' && (
            <div className="bg-white dark:bg-[#071D2B] border border-slate-200 dark:border-slate-800 rounded-2xl p-6 space-y-5">
              <h2 className="text-lg font-black text-[#004457] dark:text-white">
                {isAr ? 'تقارير وإحصائيات منصة متاجر قبس' : 'QABS Stores Platform Reports'}
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
                <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-900 border">
                  <div className="text-xs text-slate-500">{isAr ? 'إجمالي المتاجر' : 'Total Stores'}</div>
                  <div className="text-2xl font-black text-[#004457] dark:text-white mt-1">{stores.length}</div>
                </div>
                <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-900 border">
                  <div className="text-xs text-slate-500">{isAr ? 'إجمالي المنتجات المعزولة' : 'Total Products'}</div>
                  <div className="text-2xl font-black text-[#004457] dark:text-white mt-1">{products.length}</div>
                </div>
                <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-900 border">
                  <div className="text-xs text-slate-500">{isAr ? 'إجمالي الطلبات' : 'Total Orders'}</div>
                  <div className="text-2xl font-black text-[#004457] dark:text-white mt-1">{orders.length}</div>
                </div>
                <div className="p-4 rounded-2xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200">
                  <div className="text-xs text-emerald-800 font-bold">{isAr ? 'حجم مبيعات المتاجر GMV' : 'Platform GMV'}</div>
                  <div className="text-2xl font-black text-emerald-700 mt-1">${totalPlatformGMV.toLocaleString()}</div>
                </div>
              </div>
            </div>
          )}

          {/* 11. AUDIT LOGS (سجل العمليات — تتبع جميع التغييرات) */}
          {activeTab === 'audit_logs' && (
            <div className="bg-white dark:bg-[#071D2B] border border-slate-200 dark:border-slate-800 rounded-2xl p-6 space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-lg font-black text-[#004457] dark:text-white">
                  {isAr ? 'سجل العمليات المركزي والنسخ الاحتياطي' : 'Central Audit Logs & Backups'}
                </h2>
                <button
                  type="button"
                  disabled
                  title={isAr ? 'النسخ الاحتياطي يتطلب خدمة تخزين معتمدة' : 'Backup requires an approved storage service'}
                  className="px-3.5 py-2 rounded-xl bg-slate-300 text-slate-600 text-xs font-bold cursor-not-allowed"
                >
                  {isAr ? 'النسخ الاحتياطي غير متاح بعد' : 'Backup unavailable'}
                </button>
              </div>
              {auditError && <p className="rounded-xl bg-red-50 text-red-700 px-4 py-3 text-xs font-bold">{auditError}</p>}
              {serverAuditEvents === null ? (
                <p className="text-sm text-slate-500">{isAr ? 'جارٍ تحميل سجل العمليات من الخدمة الخلفية…' : 'Loading audit events from the backend…'}</p>
              ) : serverAuditEvents.length === 0 ? (
                <p className="text-sm text-slate-500">{isAr ? 'لا توجد أحداث تدقيق متاحة.' : 'No audit events available.'}</p>
              ) : (
                <div className="space-y-2.5">
                  {serverAuditEvents.map(event => (
                    <div
                      key={event.id}
                      className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex items-center justify-between gap-4 text-xs"
                    >
                      <div>
                        <div className="font-bold text-[#004457] dark:text-white">
                          {event.action || (isAr ? 'حدث إداري' : 'Admin event')}
                        </div>
                        <div className="text-[11px] text-slate-500">
                          {event.actor_user_id || 'system'} • <span className="font-mono">{event.resource_type || '-'}{event.resource_id ? `:${event.resource_id}` : ''}</span>
                        </div>
                      </div>
                      <div className="text-right">
                        <div className="text-[11px] font-mono text-slate-400">{event.created_at || '-'}</div>
                        <div className="text-[11px] text-slate-500">{event.outcome || (isAr ? 'مسجل' : 'recorded')}</div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </main>
      </div>
    </div>
  );
};
