import React, { useState } from 'react';
import { useApp } from '../context/AppContext.tsx';
import {
  FileCode2,
  FolderGit2,
  CheckCircle2,
  Copy,
  Check,
  Terminal,
  ShieldCheck,
  Server,
  Cloud,
  Layers,
  Database,
  ExternalLink,
  Play
} from 'lucide-react';

export const TemplateHubView: React.FC = () => {
  const { language, showToast } = useApp();
  const isAr = language === 'ar';

  const [activeTab, setActiveTab] = useState<'overview' | 'modules' | 'database' | 'setup' | 'security'>('overview');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [testRunning, setTestRunning] = useState(false);
  const acceptanceChecks = [
    { id: 'health', nameAr: 'فحص صحة المعاينة', nameEn: 'Preview health endpoint' },
    { id: 'api', nameAr: 'استجابة واجهة API', nameEn: 'Studio API configuration' },
    { id: 'session', nameAr: 'حماية جلسة الدخول', nameEn: 'Session authentication guard' },
    { id: 'workspace', nameAr: 'حماية مساحة العمل', nameEn: 'Workspace authorization guard' },
    { id: 'stage', nameAr: 'عزل بيئة المعاينة', nameEn: 'Preview environment stage' },
    { id: 'payments', nameAr: 'تعطيل المدفوعات الحقيقية', nameEn: 'Live payments disabled' }
  ];
  const [testResults, setTestResults] = useState<Record<string, 'passed' | 'failed' | 'not_run'>>({});
  const [testDetails, setTestDetails] = useState<Record<string, string>>({});

  const passedCount = acceptanceChecks.filter(check => testResults[check.id] === 'passed').length;
  const checksRun = Object.keys(testResults).length > 0;

  const copyToClipboard = (text: string, key: string) => {
    navigator.clipboard.writeText(text);
    setCopiedKey(key);
    showToast(isAr ? 'تم نسخ النص إلى الحافظة' : 'Copied to clipboard');
    setTimeout(() => setCopiedKey(null), 2000);
  };

  const runAllAcceptanceTests = async () => {
    setTestRunning(true);
    const fetchJson = async (path: string) => {
      try {
        const response = await fetch(path, { credentials: 'same-origin', cache: 'no-store' });
        const contentType = response.headers.get('content-type') || '';
        const body = contentType.toLowerCase().includes('application/json') ? await response.json() : null;
        return { status: response.status, body };
      } catch {
        return { status: 0, body: null };
      }
    };
    try {
      const [health, config, me, stores] = await Promise.all([
        fetchJson('/health'),
        fetchJson('/studio/api/config'),
        fetchJson('/studio/api/me'),
        fetchJson('/studio/api/workspace-stores')
      ]);
      const results = {
        health: health.status === 200 && health.body?.status === 'ok' && health.body?.api === 'ok',
        api: config.status === 200 && !!config.body,
        session: me.status === 200 || me.status === 401,
        workspace: me.status === 401 ? stores.status === 401 : me.status === 200 && [200, 403].includes(stores.status),
        stage: config.status === 200 && config.body?.stage === 'isolated-preview',
        payments: health.body?.payments === false && config.body?.payments === false
      };
      setTestResults(Object.fromEntries(Object.entries(results).map(([key, ok]) => [key, ok ? 'passed' : 'failed'])));
      setTestDetails({
        health: `HTTP ${health.status}`,
        api: `HTTP ${config.status}`,
        session: `HTTP ${me.status}`,
        workspace: `HTTP ${stores.status}`,
        stage: config.body?.stage || 'unknown',
        payments: config.body?.payments === false ? 'disabled' : 'not confirmed disabled'
      });
      const passed = Object.values(results).filter(Boolean).length;
      showToast(isAr
        ? `اجتاز ${passed} من ${acceptanceChecks.length} فحوصات تشغيل المعاينة.`
        : `${passed} of ${acceptanceChecks.length} Preview runtime checks passed.`);
    } finally {
      setTestRunning(false);
    }
  };

  const modulesList = [
    { name: 'qabs-core', descAr: 'النواة الرئيسية، إدارة الحالة المشتركة، وتكوينات البيئة', descEn: 'Platform kernel, shared state & environment bootstrapping' },
    { name: 'qabs-admin', descAr: 'لوحة التحكم المركزية Super Admin، سجل التدقيق، وإدارة الموظفين', descEn: 'Master administrative portal, RBAC & compliance audit logs' },
    { name: 'qabs-customer-dashboard', descAr: 'بوابة العميل والتاجر، متابعة الشركات، والأرصدة', descEn: 'Client merchant portal, formation tracker & credits ledger' },
    { name: 'qabs-store-builder', descAr: 'محرك إنشاء وتخصيص المتاجر، الكتالوج، وإدارة المخزون', descEn: 'Standalone storefront designer, catalog CRUD & stock tracking' },
    { name: 'qabs-multi-store', descAr: 'بنية المتاجر المتعددة المعزولة مع دعم النطاقات الخاصة', descEn: 'Isolated multi-tenant eCommerce engine with custom domains' },
    { name: 'qabs-formation', descAr: 'بوابة تأسيس الشركات الأمريكية (Wyoming/Delaware)', descEn: 'Official state incorporation filings, Articles & EIN pipeline' },
    { name: 'qabs-compliance', descAr: 'متابعة التقارير السنوية للولاية، والوكيل المسجل والتجديدات', descEn: 'Annual state compliance calendar & franchise tax tracking' },
    { name: 'qabs-payments', descAr: 'تكاملات Stripe Connect و Tap Payments و Moyasar المعتمدة', descEn: 'Payment processor gateways, 3D-Secure & webhook handlers' },
    { name: 'qabs-billing', descAr: 'الاشتراكات الشهرية والسنوية، المحفظة مسبقة الدفع، الفواتير، والاسترداد', descEn: 'Recurring subscriptions, pre-paid wallet, invoices & refunds' },
    { name: 'qabs-ai', descAr: 'استوديو الذكاء الاصطناعي لصياغة القرارات وكتابة الإعلانات عبر Gemini', descEn: 'AI workflow studio for legal drafting & high-converting copy' },
    { name: 'qabs-crm', descAr: 'مركز تذاكر الدعم الفني والاستشارات القانونية', descEn: 'Client inquiries, legal advisory & support escalation desk' },
    { name: 'qabs-integrations', descAr: 'تكاملات شوبيفاي، كلاود فلير، ميركوري، ووايز', descEn: 'Turnkey adapters for Shopify, Cloudflare Edge & Mercury Bank' }
  ];

  return (
    <div className="w-full bg-[#03131D] text-slate-100 min-h-screen py-8">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-6 border-b border-cyan-950/60">
          <div>
            <div className="flex items-center gap-2">
              <FolderGit2 className="w-6 h-6 text-[#D4AF37]" />
              <h1 className="text-xl sm:text-2xl font-bold text-white">
                QABS-UNIFIED-PLATFORM-TEMPLATE
              </h1>
              <span className="text-xs px-2.5 py-0.5 rounded-full bg-cyan-950/60 text-cyan-300 font-mono border border-cyan-800">
                GitHub Template Ready
              </span>
            </div>
            <p className="text-xs text-slate-400 mt-1">
              {isAr
                ? 'مستودع قالب مستقل جاهز للاستخدام والتوزيع، مع التوثيق الكامل، واختبارات القبول، وأدلة النشر على Shopify و Cloudflare'
                : 'Production-ready GitHub Template for independent deployment, documentation, acceptance tests, and edge deployment'}
            </p>
          </div>

          <div className="flex items-center gap-3">
            <button
              onClick={runAllAcceptanceTests}
              disabled={testRunning}
              className="px-4 py-2 bg-gradient-to-r from-[#00A389] to-[#2DD4BF] text-slate-950 font-bold text-xs rounded-lg cursor-pointer flex items-center gap-2 shadow-sm"
            >
              <Play className={`w-3.5 h-3.5 ${testRunning ? 'animate-spin' : ''}`} />
              <span>{isAr ? 'فحص تشغيل المعاينة' : 'Run Preview Checks'}</span>
            </button>
          </div>
        </div>

        {/* Tab Navigation */}
        <div className="flex items-center gap-2 border-b border-cyan-950/80 overflow-x-auto pb-1 text-xs">
          <button
            onClick={() => setActiveTab('overview')}
            className={`px-4 py-2 font-medium rounded-t-lg transition-colors cursor-pointer flex items-center gap-1.5 ${
              activeTab === 'overview'
                ? 'bg-[#082030] text-[#D4AF37] border-t-2 border-[#D4AF37] font-bold'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            <FolderGit2 className="w-3.5 h-3.5" />
            <span>{isAr ? 'نظرة عامة والتوثيق' : 'Repository Overview'}</span>
          </button>

          <button
            onClick={() => setActiveTab('modules')}
            className={`px-4 py-2 font-medium rounded-t-lg transition-colors cursor-pointer flex items-center gap-1.5 ${
              activeTab === 'modules'
                ? 'bg-[#082030] text-[#00A389] border-t-2 border-[#00A389] font-bold'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            <Layers className="w-3.5 h-3.5" />
            <span>{isAr ? 'هيكل الوحدات (12 Modules)' : 'Modular Subsystems'}</span>
          </button>

          <button
            onClick={() => setActiveTab('database')}
            className={`px-4 py-2 font-medium rounded-t-lg transition-colors cursor-pointer flex items-center gap-1.5 ${
              activeTab === 'database'
                ? 'bg-[#082030] text-cyan-300 border-t-2 border-cyan-300 font-bold'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            <Database className="w-3.5 h-3.5" />
            <span>{isAr ? 'مخططات قواعد البيانات (Schemas)' : 'Database Schemas'}</span>
          </button>

          <button
            onClick={() => setActiveTab('setup')}
            className={`px-4 py-2 font-medium rounded-t-lg transition-colors cursor-pointer flex items-center gap-1.5 ${
              activeTab === 'setup'
                ? 'bg-[#082030] text-[#D4AF37] border-t-2 border-[#D4AF37] font-bold'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            <Terminal className="w-3.5 h-3.5" />
            <span>{isAr ? 'أدلة التثبيت والنشر (SETUP & ENV)' : 'Installation & Edge Deployment'}</span>
          </button>

          <button
            onClick={() => setActiveTab('security')}
            className={`px-4 py-2 font-medium rounded-t-lg transition-colors cursor-pointer flex items-center gap-1.5 ${
              activeTab === 'security'
                ? 'bg-[#082030] text-emerald-400 border-t-2 border-emerald-400 font-bold'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            <ShieldCheck className="w-3.5 h-3.5" />
            <span>{isAr ? 'تقرير الأمان والتراخيص' : 'Security & License Audit'}</span>
          </button>
        </div>

        {/* Tab 1: Overview & Acceptance Tests */}
        {activeTab === 'overview' && (
          <div className="space-y-6">
            {/* Acceptance Tests Results Card */}
            <div className="p-6 rounded-xl bg-[#082030] border border-cyan-950/80 space-y-4">
              <div className="flex justify-between items-center pb-3 border-b border-slate-800">
                <h3 className="text-sm font-bold text-white flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                  <span>{isAr ? 'فحوصات تشغيل المعاينة الفعلية' : 'Live Preview Runtime Checks'}</span>
                </h3>
                <span className="text-[11px] font-mono text-amber-300 bg-amber-950/50 px-2 py-0.5 rounded border border-amber-800">
                  {checksRun ? `${passedCount} / ${acceptanceChecks.length} PASS` : (isAr ? 'لم يُنفّذ بعد' : 'NOT RUN')}
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
                {acceptanceChecks.map(check => {
                  const status = testResults[check.id] || 'not_run';
                  const statusLabel = status === 'passed' ? 'PASS' : status === 'failed' ? 'FAIL' : 'NOT RUN';
                  const statusClass = status === 'passed' ? 'text-emerald-400' : status === 'failed' ? 'text-rose-400' : 'text-amber-300';
                  return (
                    <div key={check.id} className="p-3 bg-[#051724] border border-cyan-950/60 rounded-lg flex flex-col gap-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs text-slate-200">{isAr ? check.nameAr : check.nameEn}</span>
                        <span className={`text-[10px] ${statusClass} font-mono font-bold`}>{statusLabel}</span>
                      </div>
                      {testDetails[check.id] && <span className="text-[10px] text-slate-500 font-mono">{testDetails[check.id]}</span>}
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Quick Clone & Command Snippet */}
            <div className="p-6 rounded-xl bg-[#082030] border border-cyan-950/80 space-y-4">
              <div className="flex justify-between items-center pb-2 border-b border-slate-800">
                <span className="text-xs font-bold text-white">
                  {isAr ? 'استخدام القالب عبر GitHub CLI أو Clone:' : 'Clone & Instantiate Template:'}
                </span>
                <button
                  onClick={() =>
                    copyToClipboard(
                      'gh repo clone YELLOWSTORL12/Qabs-123 my-qabs-platform',
                      'gh_cmd'
                    )
                  }
                  className="text-xs text-[#D4AF37] hover:underline flex items-center gap-1 cursor-pointer"
                >
                  {copiedKey === 'gh_cmd' ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{isAr ? 'نسخ الأمر' : 'Copy Command'}</span>
                </button>
              </div>

              <div className="p-4 rounded-lg bg-[#03131D] border border-cyan-950 font-mono text-xs text-cyan-300 leading-relaxed overflow-x-auto">
                <div># 1. Clone the approved QABS repository</div>
                <div className="text-white">gh repo clone YELLOWSTORL12/Qabs-123 my-qabs-platform</div>
                <div className="mt-2 text-slate-500"># 2. Install dependencies & run locally</div>
                <div className="text-white">cd my-qabs-platform && npm install && npm run dev</div>
              </div>
            </div>
          </div>
        )}

        {/* Tab 2: 12 Modular Subsystems */}
        {activeTab === 'modules' && (
          <div className="p-6 rounded-xl bg-[#082030] border border-cyan-950/80 space-y-4">
            <div className="pb-3 border-b border-slate-800">
              <h3 className="text-sm font-bold text-white flex items-center gap-2">
                <Layers className="w-4 h-4 text-[#00A389]" />
                <span>{isAr ? 'هيكل وحدات النظام المستقلة (Modular Architecture)' : 'Modular Subsystems Architecture'}</span>
              </h3>
              <p className="text-xs text-slate-400">
                {isAr ? 'تصميم معياري بنواة منفصلة يضمن سهولة الصيانة والتوسع دون تشابك' : 'Decoupled domain modules communicating via explicit interfaces'}
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {modulesList.map((mod, i) => (
                <div key={i} className="p-4 rounded-xl bg-[#051724] border border-cyan-950 space-y-2">
                  <div className="flex items-center gap-2">
                    <span className="w-2 h-2 rounded-full bg-[#D4AF37]" />
                    <span className="font-mono text-xs font-bold text-[#D4AF37]">{mod.name}</span>
                  </div>
                  <p className="text-xs text-slate-300 leading-relaxed">
                    {isAr ? mod.descAr : mod.descEn}
                  </p>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Tab 3: Database Schemas */}
        {activeTab === 'database' && (
          <div className="p-6 rounded-xl bg-[#082030] border border-cyan-950/80 space-y-4">
            <div className="flex justify-between items-center pb-2 border-b border-slate-800">
              <div>
                <h3 className="text-sm font-bold text-white flex items-center gap-2">
                  <Database className="w-4 h-4 text-cyan-300" />
                  <span>{isAr ? 'أمثلة توضيحية لمخططات البيانات' : 'Illustrative Database Schema Examples'}</span>
                </h3>
                <p className="mt-2 text-[11px] text-amber-300">{isAr ? 'هذه أمثلة توثيقية فقط، وليست مخطط D1 المنشور أو دليلاً على إنشاء الجداول.' : 'Illustrative examples only; not the deployed D1 schema and not proof that these tables exist.'}</p>
              </div>
              <button
                onClick={() =>
                  copyToClipboard(
                    `-- QABS Platform Schemas
CREATE TABLE companies (
  id VARCHAR(64) PRIMARY KEY,
  company_name VARCHAR(255) NOT NULL,
  jurisdiction VARCHAR(64) NOT NULL,
  ein VARCHAR(64),
  status VARCHAR(32) DEFAULT 'under_review',
  filing_date DATE NOT NULL,
  renewal_due_date DATE NOT NULL
);

CREATE TABLE store_instances (
  id VARCHAR(64) PRIMARY KEY,
  name VARCHAR(255) NOT NULL,
  subdomain VARCHAR(128) UNIQUE NOT NULL,
  theme VARCHAR(64) DEFAULT 'gold_executive',
  total_revenue NUMERIC(12, 2) DEFAULT 0.00
);`,
                    'sql_ddl'
                  )
                }
                className="text-xs text-[#D4AF37] hover:underline flex items-center gap-1 cursor-pointer"
              >
                {copiedKey === 'sql_ddl' ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{isAr ? 'نسخ المخطط' : 'Copy DDL'}</span>
              </button>
            </div>

            <div className="p-4 rounded-lg bg-[#03131D] border border-cyan-950 font-mono text-xs text-slate-300 overflow-x-auto leading-relaxed">
              <pre>{`-- 1. Corporate Formations Table
CREATE TABLE companies (
  id VARCHAR(64) PRIMARY KEY,
  company_name VARCHAR(255) NOT NULL,
  jurisdiction VARCHAR(64) NOT NULL, -- 'US_WYOMING', 'US_DELAWARE'
  ein VARCHAR(64),
  state_file_number VARCHAR(64),
  registered_agent VARCHAR(255),
  status VARCHAR(32) DEFAULT 'under_review',
  filing_date DATE NOT NULL,
  renewal_due_date DATE NOT NULL
);

-- 2. Isolated Multi-Store Instances
CREATE TABLE store_instances (
  id VARCHAR(64) PRIMARY KEY,
  tenant_id VARCHAR(64) NOT NULL,
  name VARCHAR(255) NOT NULL,
  subdomain VARCHAR(128) UNIQUE NOT NULL,
  custom_domain VARCHAR(255),
  currency VARCHAR(8) DEFAULT 'USD',
  theme VARCHAR(64) DEFAULT 'gold_executive',
  total_revenue NUMERIC(12, 2) DEFAULT 0.00
);

-- 3. Invoices & Subscriptions Ledger
CREATE TABLE billing_invoices (
  id VARCHAR(64) PRIMARY KEY,
  invoice_number VARCHAR(64) UNIQUE NOT NULL,
  tenant_id VARCHAR(64) NOT NULL,
  amount NUMERIC(10, 2) NOT NULL,
  status VARCHAR(32) DEFAULT 'paid',
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);`}</pre>
            </div>
          </div>
        )}

        {/* Tab 4: Installation & Edge Deployment */}
        {activeTab === 'setup' && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {/* Cloudflare Pages / Workers */}
            <div className="p-6 rounded-xl bg-[#082030] border border-cyan-950/80 space-y-4">
              <div className="flex items-center gap-2 text-amber-400">
                <Cloud className="w-5 h-5" />
                <h3 className="text-sm font-bold text-white">Cloudflare Pages & Edge Workers Setup</h3>
              </div>
              <p className="text-xs text-slate-300 leading-relaxed">
                {isAr
                  ? 'هذه المعاينة منشورة عبر مشروع Cloudflare Pages مستقل، ويرتبط مسار /studio/api بخادم D1/R2 معزول. لا يوجد ربط بخدمات الإنتاج.'
                  : 'This Preview uses a dedicated Cloudflare Pages project; /studio/api is bound to an isolated D1/R2 Worker. No production services are bound.'}
              </p>
              <div className="p-3 rounded-lg bg-[#03131D] border border-cyan-950 font-mono text-[11px] text-cyan-300">
                <div># Dedicated Preview deployment</div>
                <div className="text-white">Branch: preview/deploy-20261123</div>
                <div className="text-white">Project: qabs-portal-preview</div>
                <div className="text-white">STUDIO_API → isolated staging Worker</div>
              </div>
            </div>

            {/* Shopify Theme & Storefront App */}
            <div className="p-6 rounded-xl bg-[#082030] border border-cyan-950/80 space-y-4">
              <div className="flex items-center gap-2 text-[#00A389]">
                <Server className="w-5 h-5" />
                <h3 className="text-sm font-bold text-white">Shopify Storefront & Liquid Connector</h3>
              </div>
              <p className="text-xs text-slate-300 leading-relaxed">
                {isAr
                  ? 'تكامل Shopify غير مفعّل في المعاينة؛ لا تتم مزامنة المتاجر أو تعديل الثيم أو Checkout.'
                  : 'Shopify integration is not enabled in Preview; no store sync, theme change or Checkout update.'}
              </p>
              <div className="p-3 rounded-lg bg-[#03131D] border border-cyan-950 font-mono text-[11px] text-emerald-300">
                <div># Shopify Theme Push CLI</div>
                <div className="text-white">Shopify connection is not enabled in Preview.</div>
                <div className="text-white">No checkout, theme or payment settings are changed.</div>
              </div>
            </div>
          </div>
        )}

        {/* Tab 5: Security & License Audit */}
        {activeTab === 'security' && (
          <div className="p-6 rounded-xl bg-[#082030] border border-cyan-950/80 space-y-4">
            <div className="flex justify-between items-center pb-3 border-b border-slate-800">
              <h3 className="text-sm font-bold text-white flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-emerald-400" />
                <span>{isAr ? 'تقرير الأمان والتحقق من التراخيص' : 'Security & Licensing Compliance Report'}</span>
              </h3>
              <span className="text-xs text-amber-300 font-mono">{isAr ? 'الحالة: جزئي — معاينة فقط' : 'Status: PARTIAL — PREVIEW ONLY'}</span>
            </div>

            <div className="space-y-3 text-xs">
              <div className="p-3 rounded-lg bg-[#051724] border border-cyan-950 flex justify-between items-center gap-3">
                <span className="text-slate-300">{isAr ? 'مصادقة الجلسات عبر الخادم:' : 'Server-backed session authentication:'}</span>
                <span className="text-emerald-400 font-mono font-bold">PASS — Preview API</span>
              </div>
              <div className="p-3 rounded-lg bg-[#051724] border border-cyan-950 flex justify-between items-center gap-3">
                <span className="text-slate-300">{isAr ? 'المدفوعات الحقيقية:' : 'Live payments:'}</span>
                <span className="text-emerald-400 font-mono font-bold">DISABLED</span>
              </div>
              <div className="p-3 rounded-lg bg-[#051724] border border-cyan-950 flex justify-between items-center gap-3">
                <span className="text-slate-300">{isAr ? 'بيانات المتاجر والطلبات والعملاء:' : 'Store, order and customer records:'}</span>
                <span className="text-amber-300 font-mono font-bold">NOT VERIFIED — LOCAL DEMO</span>
              </div>
              <div className="p-3 rounded-lg bg-[#051724] border border-cyan-950 flex justify-between items-center gap-3">
                <span className="text-slate-300">{isAr ? 'عزل المستأجرين والنسخ الاحتياطية:' : 'Tenant isolation and backups:'}</span>
                <span className="text-amber-300 font-mono font-bold">NOT VERIFIED</span>
              </div>
              <div className="p-3 rounded-lg bg-[#051724] border border-cyan-950 flex justify-between items-center gap-3">
                <span className="text-slate-300">{isAr ? 'التحقق من البريد واستعادة كلمة المرور:' : 'Email verification and password recovery:'}</span>
                <span className="text-amber-300 font-mono font-bold">NOT CONFIGURED</span>
              </div>
              <div className="p-3 rounded-lg bg-[#051724] border border-cyan-950 flex justify-between items-center gap-3">
                <span className="text-slate-300">{isAr ? 'فحص أنماط الأسرار في المصدر:' : 'Source secret-pattern scan:'}</span>
                <span className="text-emerald-400 font-mono font-bold">PASS — CI ONLY</span>
              </div>
              <p className="text-[11px] text-amber-300">{isAr ? 'لا تعتبر هذه اللوحة شهادة امتثال أو اختبار اختراق. يلزم استكمال الاختبارات المستقلة قبل استقبال العملاء.' : 'This panel is not a compliance certificate or penetration test. Independent checks are still required before accepting customers.'}</p>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
