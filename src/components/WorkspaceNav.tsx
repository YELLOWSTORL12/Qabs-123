import React, { useEffect, useState } from 'react';
import { Menu, X, LayoutDashboard, Store, PlusCircle, Palette, FileText, ShoppingBag, Package, Truck, Users, Tag, CreditCard, Globe, Puzzle, BarChart3, Settings, Building2, Headphones, Bell, Sparkles, ClipboardList } from 'lucide-react';
import { useApp } from '../context/AppContext.tsx';

type NavItem = { slug: string; ar: string; en: string; desc: string; icon: React.ElementType; badge?: string };

const groups: { ar: string; en: string; items: NavItem[] }[] = [
  { ar: 'إدارة المتجر', en: 'Store management', items: [
    { slug: 'overview', ar: 'الرئيسية', en: 'Overview', desc: 'ملخص المبيعات والطلبات', icon: LayoutDashboard },
    { slug: 'stores', ar: 'متاجري', en: 'My Stores', desc: 'إنشاء عدة متاجر وإدارتها', icon: Store },
    { slug: 'create-store', ar: 'إنشاء متجر', en: 'Create Store', desc: 'الاسم والنشاط والعملة', icon: PlusCircle },
    { slug: 'design', ar: 'تصميم المتجر', en: 'Store Design', desc: 'القوالب والألوان والخطوط', icon: Palette },
    { slug: 'pages', ar: 'الصفحات', en: 'Pages', desc: 'محتوى المتجر وروابطه', icon: FileText },
    { slug: 'products', ar: 'المنتجات', en: 'Products', desc: 'الكتالوج والأسعار والتصنيفات', icon: ShoppingBag },
    { slug: 'inventory', ar: 'المخزون', en: 'Inventory', desc: 'الكميات والتنبيهات', icon: Package },
  ]},
  { ar: 'المبيعات والطلبات', en: 'Sales & orders', items: [
    { slug: 'orders', ar: 'الطلبات', en: 'Orders', desc: 'التجهيز والشحن والتتبع', icon: Truck },
    { slug: 'customers', ar: 'العملاء', en: 'Customers', desc: 'الملفات وسجل المشتريات', icon: Users },
    { slug: 'discounts', ar: 'الخصومات', en: 'Discounts', desc: 'الكوبونات والعروض', icon: Tag },
  ]},
  { ar: 'التشغيل والتكاملات', en: 'Operations & integrations', items: [
    { slug: 'payments', ar: 'الدفع', en: 'Payments', desc: 'بوابات الدفع والتحصيل', icon: CreditCard },
    { slug: 'shipping', ar: 'الشحن', en: 'Shipping', desc: 'المناطق والأسعار والتوصيل', icon: Truck },
    { slug: 'domains', ar: 'النطاقات', en: 'Domains', desc: 'ربط نطاق مستقل', icon: Globe },
    { slug: 'apps', ar: 'التطبيقات', en: 'Apps', desc: 'التكاملات والإضافات', icon: Puzzle },
    { slug: 'analytics', ar: 'التحليلات', en: 'Analytics', desc: 'المبيعات والأداء من قاعدة البيانات', icon: BarChart3 },
    { slug: 'wallet', ar: 'المحفظة والأرصدة', en: 'Wallet & balances', desc: 'الأرصدة وسجل الاستخدام', icon: Sparkles },
    { slug: 'notifications', ar: 'الإشعارات', en: 'Notifications', desc: 'التنبيهات وحالة القراءة', icon: Bell },
  ]},
  { ar: 'الحساب والخدمات', en: 'Account & services', items: [
    { slug: 'settings', ar: 'الإعدادات', en: 'Settings', desc: 'بيانات المتجر والصلاحيات', icon: Settings },
    { slug: 'formation', ar: 'تأسيس الشركات', en: 'Company Formation', desc: 'الطلبات والملفات والوثائق', icon: Building2 },
    { slug: 'services', ar: 'طلبات الخدمات', en: 'Service Requests', desc: 'إنشاء ومتابعة الطلبات', icon: ClipboardList },
    { slug: 'support', ar: 'الدعم والتذاكر', en: 'Support & Tickets', desc: 'المراسلات ومتابعة الدعم', icon: Headphones },
  ]},
];

const currentSlug = () => window.location.hash.match(/^#\/workspace\/([^?]+)/)?.[1] || 'overview';

export const WorkspaceNav: React.FC = () => {
  const { language } = useApp();
  const isAr = language === 'ar';
  const [open, setOpen] = useState(() => typeof window === 'undefined' || window.innerWidth >= 1024);
  const [active, setActive] = useState(currentSlug);

  useEffect(() => {
    const sync = () => setActive(currentSlug());
    window.addEventListener('hashchange', sync);
    window.addEventListener('popstate', sync);
    return () => { window.removeEventListener('hashchange', sync); window.removeEventListener('popstate', sync); };
  }, []);

  return (
    <aside className="qabs-workspace-nav" dir={isAr ? 'rtl' : 'ltr'}>
      <div className="qabs-workspace-nav__head">
        <div>
          <div className="qabs-workspace-nav__eyebrow">{isAr ? 'مساحة العمل' : 'Workspace'}</div>
          <div className="qabs-workspace-nav__title">{isAr ? 'إدارة متجرك' : 'Manage your store'}</div>
        </div>
        <button type="button" className="qabs-workspace-nav__icon" onClick={() => setOpen(value => !value)} aria-expanded={open} aria-controls="qabs-workspace-sections" aria-label={isAr ? 'إظهار أو إخفاء الأقسام' : 'Show or hide sections'}>
          {open ? <X size={18} /> : <Menu size={18} />}
        </button>
      </div>
      {open && <nav id="qabs-workspace-sections" className="qabs-workspace-nav__body" aria-label={isAr ? 'أقسام مساحة العمل' : 'Workspace sections'}>
        <div className="qabs-workspace-nav__note">{isAr ? 'كل قسم يفتح على رابط مستقل' : 'Every section has its own link'}</div>
        {groups.map(group => <section key={group.en} className="qabs-workspace-nav__group">
          <h2>{isAr ? group.ar : group.en}</h2>
          {group.items.map(item => {
            const Icon = item.icon;
            const selected = active === item.slug;
            return <a key={item.slug} href={`#/workspace/${item.slug}`} aria-current={selected ? 'page' : undefined} className={`qabs-workspace-nav__item${selected ? ' is-active' : ''}`} onClick={() => { setActive(item.slug); if (window.innerWidth < 1024) setOpen(false); }}>
              <span className="qabs-workspace-nav__item-main"><Icon size={17} aria-hidden="true" /><span><strong>{isAr ? item.ar : item.en}</strong><small>{item.desc}</small></span></span>
              {item.badge && <em>{item.badge}</em>}
            </a>;
          })}
        </section>)}
      </nav>}
    </aside>
  );
};
