import React, { useEffect, useState } from 'react';
import { useApp } from '../context/AppContext.tsx';
import {
  CreditCard,
  Check,
  Sparkles,
  ArrowRight,
  ArrowLeft,
  FileText,
  DollarSign,
  TrendingUp,
  RotateCcw,
  Plus,
  Download,
  AlertCircle,
  ShieldCheck,
  Wallet
} from 'lucide-react';
import { SUBSCRIPTION_PLANS } from '../data/mockData.ts';
import { createStudioApi } from '../services/studioApi.mjs';

type ServerInvoice = {
  id: string;
  invoice_number?: string;
  issued_at?: string;
  description?: string;
  client_name?: string;
  amount_minor?: number;
  amount?: number;
  currency?: string;
  status?: string;
};

export const BillingSubscriptionView: React.FC = () => {
  const {
    language,
    subscription
  } = useApp();

  const isAr = language === 'ar';

  const [billingCycle, setBillingCycle] = useState<'monthly' | 'annual'>(subscription.billingCycle);
  const [selectedInvoice, setSelectedInvoice] = useState<ServerInvoice | null>(null);
  const [serverInvoices, setServerInvoices] = useState<ServerInvoice[] | null>(null);
  const [billingError, setBillingError] = useState('');

  useEffect(() => {
    let cancelled = false;
    setBillingError('');
    setServerInvoices(null);
    Promise.all([createStudioApi().listSubscriptions(), createStudioApi().listInvoices()])
      .then(([, invoicePayload]) => {
        if (!cancelled) setServerInvoices(Array.isArray(invoicePayload?.invoices) ? invoicePayload.invoices : []);
      })
      .catch(error => {
        if (cancelled) return;
        setBillingError(error?.message || (isAr ? 'تعذر تحميل بيانات الفوترة' : 'Billing data unavailable'));
        setServerInvoices([]);
      });
    return () => { cancelled = true; };
  }, [isAr]);

  const currentPlan = SUBSCRIPTION_PLANS.find(p => p.id === subscription.planId) || SUBSCRIPTION_PLANS[1];


  return (
    <div className="w-full bg-[#03131D] text-slate-100 min-h-screen py-8">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-10">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-6 border-b border-cyan-950/60">
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-xl sm:text-2xl font-bold text-white">
                {isAr ? 'الاشتراكات والفوترة' : 'Subscriptions & Billing'}
              </h1>
              <span className="text-xs px-2.5 py-0.5 rounded-full bg-[#D4AF37]/15 text-[#D4AF37] font-medium border border-[#D4AF37]/30">
                qabs-billing v2.4
              </span>
            </div>
            <p className="text-xs text-slate-400 mt-1">
              {isAr
                ? 'بيانات الفوترة للقراءة فقط؛ لا يتم تحصيل رسوم أو تنفيذ استرداد مالي من هذه الواجهة'
                : 'Read-only billing data; this view does not charge or process refunds'}
            </p>
          </div>

          {/* Quick Credit Top-up Pill */}
          <div className="flex items-center gap-3 bg-[#082030] border border-cyan-950 p-2.5 rounded-xl">
            <div className="flex items-center gap-2">
              <Wallet className="w-5 h-5 text-[#D4AF37]" />
              <div>
                <span className="text-[10px] text-slate-400 block">{isAr ? 'رصيد المحفظة مسبق الدفع:' : 'Pre-paid Balance:'}</span>
                <span className="text-sm font-black text-slate-400 tabular-nums">—</span>
              </div>
            </div>
            <button
              disabled
              title={isAr ? 'الشحن يتطلب تدفق دفع معتمد' : 'Top-up requires an approved billing flow'}
              className="px-3 py-1.5 text-xs font-bold text-slate-600 bg-slate-300 rounded-md cursor-not-allowed flex items-center gap-1"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{isAr ? 'شحن +$250' : 'Top-up +$250'}</span>
            </button>
          </div>
        </div>

        {/* Section 1: Subscription Plans & Cycle Switcher */}
        <section className="space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h2 className="text-base font-bold text-white">
                {isAr ? 'باقات الاشتراك الشهرية والسنوية' : 'Select Subscription Tier'}
              </h2>
              <p className="text-xs text-slate-400">
                {isAr ? 'وفر 20% عند اختيار الفوترة السنوية مع دعم كامل للشركات والمتاجر' : 'Save 20% with annual billing with full enterprise SLA'}
              </p>
            </div>

            {/* Monthly / Annual Toggle */}
            <div className="flex items-center p-1 bg-[#082030] border border-cyan-950 rounded-lg text-xs self-start">
              <button
                type="button"
                onClick={() => setBillingCycle('monthly')}
                className={`px-4 py-1.5 rounded-md font-semibold transition-all cursor-pointer ${
                  billingCycle === 'monthly'
                    ? 'bg-slate-800 text-white shadow-sm'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                {isAr ? 'شهري' : 'Monthly'}
              </button>
              <button
                type="button"
                onClick={() => setBillingCycle('annual')}
                className={`px-4 py-1.5 rounded-md font-semibold transition-all cursor-pointer flex items-center gap-1.5 ${
                  billingCycle === 'annual'
                    ? 'bg-[#D4AF37] text-slate-950 shadow-sm'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                <span>{isAr ? 'سنوي' : 'Annual'}</span>
                <span className="text-[10px] px-1.5 py-0.2 rounded bg-slate-950 text-[#D4AF37]">
                  {isAr ? 'وفر 20%' : '-20%'}
                </span>
              </button>
            </div>
          </div>

          {/* Pricing Cards Grid */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {SUBSCRIPTION_PLANS.map(plan => {
              const isCurrent = subscription.planId === plan.id;
              const price = billingCycle === 'annual' ? plan.priceAnnual : plan.priceMonthly;

              return (
                <div
                  key={plan.id}
                  className={`p-6 rounded-xl flex flex-col justify-between transition-all relative ${
                    isCurrent
                      ? 'bg-[#082030] border-2 border-[#D4AF37] shadow-xl shadow-[#D4AF37]/5'
                      : 'bg-[#051724] border border-cyan-950 hover:border-slate-700'
                  }`}
                >
                  {plan.popular && (
                    <span className="absolute -top-3 right-6 px-3 py-0.5 rounded-full bg-[#D4AF37] text-slate-950 text-[10px] font-bold uppercase tracking-wider">
                      {isAr ? plan.badgeAr : plan.badgeEn}
                    </span>
                  )}

                  <div className="space-y-4">
                    <div>
                      <h3 className="text-base font-bold text-white">{isAr ? plan.nameAr : plan.nameEn}</h3>
                      <p className="text-xs text-slate-400 mt-1">{isAr ? plan.descriptionAr : plan.descriptionEn}</p>
                    </div>

                    <div className="flex items-baseline gap-1 py-2 border-b border-slate-800">
                      <span className="text-3xl font-black text-white tabular-nums">${price}</span>
                      <span className="text-xs text-slate-400">
                        {isAr ? (billingCycle === 'annual' ? '/شهرياً (فاتورة سنوية)' : '/شهرياً') : '/month'}
                      </span>
                    </div>

                    <div className="space-y-2 text-xs">
                      <div className="text-[11px] font-semibold text-slate-300">
                        {isAr ? 'المواصفات الأساسية:' : 'Included Features:'}
                      </div>
                      {(isAr ? plan.featuresAr : plan.featuresEn).map((feat, i) => (
                        <div key={i} className="flex items-start gap-2 text-slate-300">
                          <Check className="w-3.5 h-3.5 text-[#00A389] shrink-0 mt-0.5" />
                          <span>{feat}</span>
                        </div>
                      ))}
                    </div>
                  </div>

                  <div className="pt-6">
                    {isCurrent ? (
                      <div className="w-full py-2.5 rounded-lg bg-[#D4AF37]/15 border border-[#D4AF37]/30 text-[#D4AF37] text-xs font-bold text-center">
                        {subscription.status === 'pending' ? (isAr ? 'اختيار تجريبي — بانتظار الدفع' : 'Demo selection — payment pending') : (isAr ? 'الباقة المختارة (تجريبي)' : 'Selected plan (demo)')}
                      </div>
                    ) : (
                      <button
                        disabled
                        title={isAr ? 'تغيير الباقة يحتاج عقد API للفوترة وموافقة المنتج' : 'Plan changes require a documented billing API contract'}
                        className="w-full py-2.5 rounded-lg bg-slate-700 text-slate-400 text-xs font-bold cursor-not-allowed flex items-center justify-center gap-1.5"
                      >
                        <span>{isAr ? 'الترقية إلى هذه الخطة' : 'Switch to this Plan'}</span>
                        {isAr ? <ArrowLeft className="w-3.5 h-3.5" /> : <ArrowRight className="w-3.5 h-3.5" />}
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {/* Section 2: Wallet & Pre-paid Credits Breakdown */}
        <section className="p-6 rounded-xl bg-[#082030] border border-cyan-950/80 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-800">
            <div>
              <h2 className="text-base font-bold text-white flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-[#D4AF37]" />
                <span>{isAr ? 'نظام الأرصدة مسبقة الدفع (Pre-paid Credits)' : 'Pre-paid Wallet & Service Credits'}</span>
              </h2>
              <p className="text-xs text-slate-400">
                {isAr
                  ? 'رصيد مرن يُستخدم تلقائياً لعمليات الذكاء الاصطناعي وتجديد التراخيص السنوية ورسوم سكرتير الولاية'
                  : 'Flexible multi-use wallet used for AI generation, annual state franchise filings, and store add-ons'}
              </p>
            </div>

            <div className="flex items-center gap-2">
              <button
                disabled
                title={isAr ? 'الشحن غير متاح قبل تفعيل مزود دفع معتمد' : 'Top-up is unavailable until an approved provider is enabled'} className="px-3 py-1.5 text-xs bg-slate-700 text-slate-400 rounded cursor-not-allowed"
              >
                +$100
              </button>
              <button
                disabled
                title={isAr ? 'الشحن غير متاح قبل تفعيل مزود دفع معتمد' : 'Top-up is unavailable until an approved provider is enabled'} className="px-3 py-1.5 text-xs bg-slate-700 text-slate-400 rounded cursor-not-allowed"
              >
                +$500
              </button>
              <button
                disabled
                title={isAr ? 'الشحن غير متاح قبل تفعيل مزود دفع معتمد' : 'Top-up is unavailable until an approved provider is enabled'} className="px-3 py-1.5 text-xs font-bold bg-slate-700 text-slate-400 rounded cursor-not-allowed"
              >
                +$1,000
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-2">
            <div className="p-4 rounded-lg bg-[#051724] border border-cyan-950">
              <span className="text-[11px] text-slate-400">{isAr ? 'الرصيد المتاح حالياً' : 'Available Balance'}</span>
              <div className="text-2xl font-black text-slate-400 tabular-nums mt-1">—</div>
            </div>
            <div className="p-4 rounded-lg bg-[#051724] border border-cyan-950">
              <span className="text-[11px] text-slate-400">{isAr ? 'استهلاك الذكاء الاصطناعي' : 'AI Studio Compute'}</span>
              <div className="text-2xl font-black text-white tabular-nums mt-1">$45.20</div>
            </div>
            <div className="p-4 rounded-lg bg-[#051724] border border-cyan-950">
              <span className="text-[11px] text-slate-400">{isAr ? 'مستحقات التجديد القادمة' : 'Upcoming Compliance Reserve'}</span>
              <div className="text-2xl font-black text-cyan-300 tabular-nums mt-1">$350.00</div>
            </div>
          </div>
        </section>

        {/* Section 3: Invoices & Receipts Vault */}
        <section className="p-6 rounded-xl bg-[#082030] border border-cyan-950/80 space-y-4">
          {billingError && <p className="rounded-xl bg-amber-950/40 border border-amber-800 px-4 py-3 text-xs text-amber-200">{billingError}</p>}
          <div className="flex items-center justify-between pb-3 border-b border-slate-800">
            <div>
              <h2 className="text-base font-bold text-white flex items-center gap-2">
                <FileText className="w-4 h-4 text-[#00A389]" />
                <span>{isAr ? 'سجل الفواتير والإيصالات الضريبية الرسمية' : 'Official Tax Invoices & Receipts Vault'}</span>
              </h2>
              <p className="text-xs text-slate-400">
                {isAr ? 'فواتير قابلة للتحميل والطباعة ومطابقة للإقرارات المحاسبية' : 'Statutory tax receipts compliant with corporate book-keeping'}
              </p>
            </div>
            <span className="text-xs font-mono text-slate-400">{serverInvoices === null ? '—' : serverInvoices.length} {isAr ? 'فواتير صادرة' : 'invoices'}</span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="bg-[#051724] text-slate-400 border-b border-cyan-950/60 font-semibold">
                <tr>
                  <th className="py-2.5 px-3">{isAr ? 'رقم الفاتورة' : 'Invoice Number'}</th>
                  <th className="py-2.5 px-3">{isAr ? 'التاريخ' : 'Date'}</th>
                  <th className="py-2.5 px-3">{isAr ? 'البيان والخدمة' : 'Description'}</th>
                  <th className="py-2.5 px-3">{isAr ? 'الجهة / الشركة' : 'Client Entity'}</th>
                  <th className="py-2.5 px-3 text-right">{isAr ? 'المبلغ' : 'Amount'}</th>
                  <th className="py-2.5 px-3 text-center">{isAr ? 'الحالة' : 'Status'}</th>
                  <th className="py-2.5 px-3 text-center">{isAr ? 'معاينة' : 'Receipt'}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/60">
                {(serverInvoices || []).map(inv => (
                  <tr key={inv.id} className="hover:bg-cyan-950/20 transition-colors">
                    <td className="py-3 px-3 font-mono font-bold text-[#D4AF37]">{inv.invoice_number || inv.id}</td>
                    <td className="py-3 px-3 text-slate-300 font-mono">{inv.issued_at || '-'}</td>
                    <td className="py-3 px-3 text-white max-w-[280px] truncate">
                      {inv.description || (isAr ? 'فاتورة محفوظة' : 'Stored invoice')}
                    </td>
                    <td className="py-3 px-3 text-slate-400">{inv.client_name || '-'}</td>
                    <td className="py-3 px-3 font-mono font-bold text-white text-right tabular-nums">
                      ${((inv.amount_minor ?? ((inv.amount || 0) * 100)) / 100).toLocaleString()}
                    </td>
                    <td className="py-3 px-3 text-center">
                      <span
                        className={`inline-block px-2 py-0.5 rounded text-[10px] font-semibold ${
                          inv.status === 'paid' || inv.status === 'succeeded'
                            ? 'bg-emerald-950 text-emerald-400 border border-emerald-800'
                            : 'bg-amber-950 text-amber-300 border border-amber-800'
                        }`}
                      >
                        {(inv.status || 'unknown').toUpperCase()}
                      </span>
                    </td>
                    <td className="py-3 px-3 text-center">
                      <button
                        onClick={() => setSelectedInvoice(inv)}
                        className="px-2.5 py-1 bg-slate-800 hover:bg-slate-700 text-[#D4AF37] rounded text-[11px] font-medium cursor-pointer inline-flex items-center gap-1"
                      >
                        <Download className="w-3 h-3" />
                        <span>{isAr ? 'عرض' : 'View'}</span>
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        {/* Section 4: Commissions Ledger & Refund Processing */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Commissions */}
          <div className="p-6 rounded-xl bg-[#082030] border border-cyan-950/80 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-800">
              <div>
                <h3 className="text-sm font-bold text-white flex items-center gap-2">
                  <TrendingUp className="w-4 h-4 text-[#D4AF37]" />
                  <span>{isAr ? 'سجل عمولات المنصة على المبيعات' : 'Platform Sales Commission Ledger'}</span>
                </h3>
                <p className="text-xs text-slate-400">
                  {isAr ? `معدل العمولة لباقة النمو: ${currentPlan.commissionFee}%` : `Current plan commission fee: ${currentPlan.commissionFee}%`}
                </p>
              </div>
            </div>

            <div className="space-y-3">
              <p className="rounded-xl border border-amber-800 bg-amber-950/30 p-4 text-xs text-amber-200">{isAr ? 'سجل العمولات يحتاج endpoint مالي موثق؛ لم نعد نعرض بيانات محلية هنا.' : 'Commission ledger requires a documented finance endpoint; local data is not displayed here.'}</p>
            </div>
          </div>

          {/* Refunds */}
          <div className="p-6 rounded-xl bg-[#082030] border border-cyan-950/80 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-800">
              <div>
                <h3 className="text-sm font-bold text-white flex items-center gap-2">
                  <RotateCcw className="w-4 h-4 text-cyan-400" />
                  <span>{isAr ? 'سجل وإجراء الاستردادات المالية (Refunds)' : 'Refund & Dispute Center'}</span>
                </h3>
                <p className="text-xs text-slate-400">
                  {isAr ? 'معالجة استرجاع المبالغ لحسابات العملاء وبوابات الدفع' : 'Stripe & Tap automated customer refund processing'}
                </p>
              </div>
              <span className="rounded-lg bg-slate-700 px-3 py-1.5 text-xs font-semibold text-slate-400">{isAr ? 'غير متاح قبل عقد الاسترداد' : 'Unavailable pending refund contract'}</span>
            </div>

            <div className="space-y-3">
              <p className="rounded-xl border border-amber-800 bg-amber-950/30 p-4 text-xs text-amber-200">{isAr ? 'الاسترداد المالي لا يُنفذ من هذه الواجهة حتى تتوفر واجهة دفع Sandbox موثقة.' : 'Refunds are disabled here until a documented sandbox payment endpoint is available.'}</p>
            </div>
          </div>
        </div>
      </div>

      {/* Invoice Receipt Modal */}
      {selectedInvoice && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-fade-in">
          <div className="bg-[#082030] border border-cyan-950 rounded-xl shadow-2xl max-w-lg w-full text-slate-100 p-6 space-y-4">
            <div className="flex justify-between items-center pb-3 border-b border-slate-800">
              <div className="flex items-center gap-2">
                <img src="/qabas-logo.png" alt="قبس | QABS" className="h-8 w-auto rounded bg-white px-2 py-0.5" />
                <span className="text-xs font-mono font-bold text-[#D4AF37]">{selectedInvoice.invoice_number || selectedInvoice.id}</span>
              </div>
              <button onClick={() => setSelectedInvoice(null)} className="text-slate-400 hover:text-white">✕</button>
            </div>

            <div className="space-y-3 text-xs">
              <div className="flex justify-between">
                <span className="text-slate-400">{isAr ? 'تاريخ الإصدار:' : 'Issue Date:'}</span>
                <span className="text-white font-mono">{selectedInvoice.issued_at || '-'}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-400">{isAr ? 'المستفيد / العميل:' : 'Billed To:'}</span>
                <span className="text-white font-semibold">{selectedInvoice.client_name || '-'}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-400">{isAr ? 'الخدمة / البيان:' : 'Service:'}</span>
                <span className="text-white">{selectedInvoice.description || (isAr ? 'فاتورة محفوظة' : 'Stored invoice')}</span>
              </div>
              <div className="flex justify-between items-center p-3 rounded-lg bg-[#051724] border border-cyan-950 text-sm">
                <span className="font-bold text-slate-300">{isAr ? 'المجموع المدفوع:' : 'Total Amount Paid:'}</span>
                <span className="font-black text-[#D4AF37] tabular-nums text-lg">${((selectedInvoice.amount_minor ?? ((selectedInvoice.amount || 0) * 100)) / 100).toLocaleString()} {selectedInvoice.currency || 'USD'}</span>
              </div>
            </div>

            <div className="pt-3 border-t border-slate-800 flex justify-end gap-2">
              <button
                type="button"
                disabled
                title={isAr ? 'تنزيل PDF يحتاج خدمة ملفات موثقة' : 'PDF download requires a documented file service'}
                className="px-4 py-2 bg-slate-700 text-slate-400 font-bold text-xs rounded cursor-not-allowed"
              >
                {isAr ? 'التنزيل غير متاح بعد' : 'Download unavailable'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Refund Modal */}
    </div>
  );
};
