import React, { useState } from 'react';
import { useApp } from '../context/AppContext.tsx';
import { useCustomizer } from '../context/CustomizerContext.tsx';
import { QabsLogo } from './QabsLogo.tsx';
import {
  Globe,
  Sun,
  Moon,
  Shield,
  Layers,
  Store,
  FileCode2,
  ChevronDown,
  UserCheck,
  CreditCard,
  Edit3,
  User,
  Menu,
  X as CloseIcon
} from 'lucide-react';
import { UserRole } from '../types/index.ts';

interface HeaderProps {
  onOpenFormationModal: () => void;
  onOpenStoreModal: () => void;
}

export const Header: React.FC<HeaderProps> = ({ onOpenFormationModal, onOpenStoreModal }) => {
  const { language, setLanguage, theme, toggleTheme, mode, setMode, user, switchRole, setAuthModalOpen } = useApp();
  const { setEditorOpen } = useCustomizer();
  const [roleMenuOpen, setRoleMenuOpen] = useState(false);
  const [actionMenuOpen, setActionMenuOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const isAr = language === 'ar';

  const roles: { role: UserRole; labelAr: string; labelEn: string }[] = [
    { role: 'super_admin', labelAr: 'مدير النظام (Super Admin)', labelEn: 'Super Admin' },
    { role: 'merchant', labelAr: 'تاجر / صاحب متجر', labelEn: 'Merchant / Founder' },
    { role: 'compliance_officer', labelAr: 'ضابط الامتثال والتأسيس', labelEn: 'Compliance Officer' },
    { role: 'support_agent', labelAr: 'أخصائي دعم العملاء', labelEn: 'Support Specialist' }
  ];

  return (
    <header className="sticky top-0 z-40 w-full bg-white/95 dark:bg-[#002B38]/95 backdrop-blur-md border-b-2 border-[#00A896]/30 text-[#003E52] dark:text-slate-100 shadow-sm transition-colors">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-20 flex items-center justify-between gap-3 sm:gap-6">
        <button type="button" aria-label={mobileMenuOpen ? "Close menu" : "Open menu"} aria-expanded={mobileMenuOpen} onClick={() => setMobileMenuOpen(v => !v)} className="md:hidden order-1 shrink-0 w-12 h-12 rounded-xl bg-[#004457] text-white grid place-items-center">{mobileMenuOpen ? <CloseIcon className="w-6 h-6" /> : <Menu className="w-6 h-6" />}</button>

        {/* Zone 1: Official QABS Brand Lockup */}
        <div className="order-3 md:order-none flex items-center gap-3 shrink-0">
          <button
            onClick={() => setMode('landing')}
            className="flex items-center gap-2 group text-left cursor-pointer focus:outline-none"
            title="QABS | قبس — متاجر إلكترونية | خدمات رقمية"
          >
            <QabsLogo size="md" className="group-hover:scale-[1.02] transition-transform" />
          </button>
        </div>

        {/* Zone 2: Navigation Links */}
        <nav className="hidden 2xl:flex items-center gap-5 text-xs font-bold">
          <button
            onClick={() => setMode('landing')}
            className={`whitespace-nowrap pb-1 border-b-2 transition-colors cursor-pointer ${
              mode === 'landing'
                ? 'border-[#00A896] text-[#004457] dark:text-[#00B8A9]'
                : 'border-transparent text-slate-600 dark:text-slate-300 hover:text-[#004457] dark:hover:text-white'
            }`}
          >
            {isAr ? 'الموقع التعريفي' : 'Showcase Website'}
          </button>

          <button
            onClick={() => setMode('portal')}
            className={`whitespace-nowrap pb-1 border-b-2 transition-colors cursor-pointer flex items-center gap-1.5 ${
              mode === 'portal'
                ? 'border-[#00A896] text-[#004457] dark:text-[#00B8A9]'
                : 'border-transparent text-slate-600 dark:text-slate-300 hover:text-[#004457] dark:hover:text-white'
            }`}
          >
            <Store className="w-3.5 h-3.5 text-[#00A896]" />
            <span>{isAr ? 'البوابة الموحدة (المتاجر والشركات)' : 'Unified Portal (Stores & Formation)'}</span>
          </button>

          <button
            onClick={() => setMode('store_builder')}
            className={`whitespace-nowrap pb-1 border-b-2 transition-colors cursor-pointer flex items-center gap-1.5 ${
              mode === 'store_builder'
                ? 'border-[#00A896] text-[#004457] dark:text-[#00B8A9]'
                : 'border-transparent text-slate-600 dark:text-slate-300 hover:text-[#004457] dark:hover:text-white'
            }`}
          >
            <Layers className="w-3.5 h-3.5 text-[#00A896]" />
            <span>{isAr ? 'منشئ المتاجر QABS Studio' : 'Store Builder'}</span>
          </button>

          <button
            onClick={() => setMode('billing')}
            className={`whitespace-nowrap pb-1 border-b-2 transition-colors cursor-pointer flex items-center gap-1.5 ${
              mode === 'billing'
                ? 'border-[#C8A24A] text-[#004457] dark:text-[#D4AF37]'
                : 'border-transparent text-slate-600 dark:text-slate-300 hover:text-[#004457] dark:hover:text-white'
            }`}
          >
            <CreditCard className="w-3.5 h-3.5 text-[#C8A24A]" />
            <span>{isAr ? 'الاشتراكات والفوترة' : 'Billing & Plans'}</span>
          </button>

          <button
            onClick={() => setMode('admin')}
            className={`whitespace-nowrap pb-1 border-b-2 transition-colors cursor-pointer flex items-center gap-1.5 ${
              mode === 'admin'
                ? 'border-[#004457] dark:border-[#D4AF37] text-[#004457] dark:text-[#D4AF37]'
                : 'border-transparent text-slate-600 dark:text-slate-300 hover:text-[#004457] dark:hover:text-white'
            }`}
          >
            <Shield className="w-3.5 h-3.5 text-[#007F8B]" />
            <span>Super Admin</span>
          </button>

          <button
            onClick={() => setMode('template_hub')}
            className={`whitespace-nowrap pb-1 border-b-2 transition-colors cursor-pointer flex items-center gap-1.5 ${
              mode === 'template_hub'
                ? 'border-[#00A896] text-[#004457] dark:text-cyan-300'
                : 'border-transparent text-slate-600 dark:text-slate-300 hover:text-[#004457] dark:hover:text-white'
            }`}
          >
            <FileCode2 className="w-3.5 h-3.5 text-[#00A896]" />
            <span>{isAr ? 'قالب GitHub' : 'GitHub Template'}</span>
          </button>
        </nav>

        {/* Zone 3: Actions (Customizer, Auth, Lang, Theme, Quick CTA) */}
        <div className="order-2 md:order-none flex items-center gap-2 shrink-0">
          {/* Live Content Customizer Trigger */}
          <button
            onClick={() => setEditorOpen(true)}
            className="hidden sm:flex items-center gap-1 px-2.5 py-1.5 text-xs font-bold text-[#004457] dark:text-[#D4AF37] bg-[#00A896]/10 hover:bg-[#00A896]/20 rounded-lg border border-[#00A896]/30 transition-colors cursor-pointer"
            title={isAr ? 'تخصيص نصوص وصور وروابط القالب' : 'Live Content Customizer'}
          >
            <Edit3 className="w-3.5 h-3.5 text-[#00A896]" />
            <span className="hidden sm:inline">{isAr ? 'تخصيص القالب' : 'Customize'}</span>
          </button>

          {/* Auth Button */}
          <button
            onClick={() => setAuthModalOpen(true)}
            className="hidden sm:flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-[#004457] dark:text-slate-200 bg-slate-100 dark:bg-slate-800/80 hover:bg-slate-200 dark:hover:bg-slate-800 rounded-lg border border-slate-300 dark:border-slate-700 transition-colors cursor-pointer"
            title={isAr ? 'تسجيل الدخول / الحساب' : 'Account Login'}
          >
            <User className="w-3.5 h-3.5 text-[#00A896]" />
            <span className="hidden sm:inline">{user.name.split(' ')[0]}</span>
          </button>

          {/* Language Switch */}
          <button
            onClick={() => setLanguage(isAr ? 'en' : 'ar')}
            className="flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-bold text-[#004457] dark:text-slate-200 bg-slate-100 dark:bg-slate-800/60 hover:bg-slate-200 dark:hover:bg-slate-800 rounded-lg border border-slate-300 dark:border-slate-700/60 transition-colors cursor-pointer"
            title={isAr ? 'Switch to English' : 'التحويل إلى العربية'}
          >
            <Globe className="w-3.5 h-3.5 text-[#00A896]" />
            <span>{isAr ? 'EN' : 'عربي'}</span>
          </button>

          {/* Theme Toggle */}
          <button
            onClick={toggleTheme}
            className="hidden sm:block p-1.5 text-[#004457] dark:text-slate-200 bg-slate-100 dark:bg-slate-800/60 hover:bg-slate-200 dark:hover:bg-slate-800 rounded-lg border border-slate-300 dark:border-slate-700/60 transition-colors cursor-pointer"
            title={theme === 'dark' ? 'الوضع النهاري الفاتح (هوية الشعار)' : 'الوضع الليلي الداكن'}
          >
            {theme === 'dark' ? <Sun className="w-4 h-4 text-[#D4AF37]" /> : <Moon className="w-4 h-4 text-[#004457]" />}
          </button>

          {/* Perspective / Role Switcher */}
          <div className="relative">
            <button
              onClick={() => {
                setRoleMenuOpen(!roleMenuOpen);
                setActionMenuOpen(false);
              }}
              className="hidden lg:flex items-center gap-2 px-3 py-1.5 text-xs font-semibold text-[#004457] dark:text-slate-200 bg-slate-100 dark:bg-slate-900/80 hover:bg-slate-200 dark:hover:bg-slate-800 rounded-lg border border-slate-300 dark:border-slate-700 transition-colors cursor-pointer"
            >
              <UserCheck className="w-3.5 h-3.5 text-[#00A896]" />
              <span className="truncate max-w-[115px]">
                {roles.find(r => r.role === user.role)?.[isAr ? 'labelAr' : 'labelEn'] || user.name}
              </span>
              <ChevronDown className="w-3 h-3 text-slate-400" />
            </button>

            {roleMenuOpen && (
              <div
                className={`absolute ${
                  isAr ? 'left-0' : 'right-0'
                } mt-2 w-64 bg-white dark:bg-[#082030] border border-slate-200 dark:border-cyan-950 rounded-xl shadow-2xl py-2 z-50 text-xs`}
              >
                <div className="px-3 py-1.5 text-slate-500 dark:text-slate-400 font-semibold border-b border-slate-100 dark:border-slate-800">
                  {isAr ? 'محاكاة الأدوار والصلاحيات (RBAC)' : 'Simulate Role Perspective'}
                </div>
                {roles.map(r => (
                  <button
                    key={r.role}
                    onClick={() => {
                      switchRole(r.role);
                      setRoleMenuOpen(false);
                    }}
                    className={`w-full text-left px-3 py-2 flex items-center justify-between hover:bg-teal-50 dark:hover:bg-cyan-900/30 transition-colors cursor-pointer ${
                      user.role === r.role
                        ? 'text-[#004457] dark:text-[#D4AF37] font-bold bg-teal-50/70 dark:bg-cyan-950/40'
                        : 'text-slate-700 dark:text-slate-300'
                    }`}
                  >
                    <span>{isAr ? r.labelAr : r.labelEn}</span>
                    {user.role === r.role && <span className="w-2 h-2 rounded-full bg-[#00A896]" />}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Primary Action Button */}
          <div className="hidden sm:block relative">
            <button
              onClick={() => {
                setActionMenuOpen(!actionMenuOpen);
                setRoleMenuOpen(false);
              }}
              className="px-3.5 py-2 text-xs font-bold text-white bg-gradient-to-r from-[#004457] via-[#006D77] to-[#00A896] hover:opacity-95 rounded-lg shadow-sm transition-all cursor-pointer flex items-center gap-1.5"
            >
              <span>{isAr ? '+ إنشاء سريع' : '+ Quick Action'}</span>
              <ChevronDown className="w-3 h-3" />
            </button>

            {actionMenuOpen && (
              <div
                className={`absolute ${
                  isAr ? 'left-0' : 'right-0'
                } mt-2 w-56 bg-white dark:bg-[#082030] border border-slate-200 dark:border-cyan-950 rounded-xl shadow-2xl py-1.5 z-50 text-xs`}
              >
                <button
                  onClick={() => {
                    setActionMenuOpen(false);
                    onOpenFormationModal();
                  }}
                  className="w-full text-left px-3 py-2.5 text-[#004457] dark:text-slate-200 hover:bg-teal-50 dark:hover:bg-cyan-900/40 flex items-center gap-2 font-semibold cursor-pointer"
                >
                  <Layers className="w-4 h-4 text-[#00A896]" />
                  <span>{isAr ? 'تأسيس شركة أمريكية / بريطانية' : 'Form US / UK Company'}</span>
                </button>
                <button
                  onClick={() => {
                    setActionMenuOpen(false);
                    onOpenStoreModal();
                  }}
                  className="w-full text-left px-3 py-2.5 text-[#004457] dark:text-slate-200 hover:bg-teal-50 dark:hover:bg-cyan-900/40 flex items-center gap-2 font-semibold cursor-pointer"
                >
                  <Store className="w-4 h-4 text-[#004457] dark:text-[#D4AF37]" />
                  <span>{isAr ? 'إطلاق متجر إلكتروني مستقل' : 'Launch New Store'}</span>
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
      {mobileMenuOpen && (
        <div className="md:hidden fixed inset-x-0 top-20 bottom-0 z-[60] overflow-y-auto bg-white text-[#003E52] shadow-2xl border-t border-slate-200">
          <div className="px-4 pt-5 pb-8 space-y-5" dir={isAr ? "rtl" : "ltr"}>
            <section className="space-y-1">
              <h2 className="px-2 py-2 text-base font-black">{isAr ? "الواجهة الرئيسية والخدمات" : "Home & Services"}</h2>
              <button onClick={() => { setMode("landing"); setMobileMenuOpen(false); }} className="w-full text-right px-3 py-3 font-bold">{isAr ? "الواجهة الرئيسية" : "Home page"}</button>
              <h2 className="px-2 pt-2 pb-1 text-base font-black">{isAr ? "بوابة العميل ومتاجري" : "Customer & Stores Portal"}</h2>
              <button onClick={() => { setMode("portal"); setMobileMenuOpen(false); }} className="w-full text-right px-3 py-3 rounded-xl bg-teal-50 font-bold">{isAr ? "البوابة الموحدة (الشركات والمتاجر)" : "Unified workspace"}</button>
              <button onClick={() => { setMode("store_builder"); setMobileMenuOpen(false); }} className="w-full text-right px-3 py-3 font-bold">{isAr ? "منشئ المتاجر QABS Studio" : "QABS Studio Store Builder"}</button>
              <button onClick={() => { setMode("billing"); setMobileMenuOpen(false); }} className="w-full text-right px-3 py-3 font-bold">{isAr ? "الاشتراكات والفوترة" : "Subscriptions & Billing"}</button>
              <button onClick={() => { setMode("admin"); setMobileMenuOpen(false); }} className="w-full text-right px-3 py-3 font-bold">لوحة Super Admin</button>
              <button onClick={() => { setMode("template_hub"); setMobileMenuOpen(false); }} className="w-full text-right px-3 py-3 font-bold">{isAr ? "قالب GitHub" : "GitHub Template"}</button>
            </section>
            <section className="border-t border-slate-200 pt-4 space-y-2">
              <label className="block px-2 text-sm font-black">{isAr ? "محاكاة دور المستخدم" : "User role preview"}</label>
              <select value={user.role} onChange={e => switchRole(e.target.value as UserRole)} className="w-full rounded-xl border border-slate-300 bg-white px-3 py-3 font-bold">{roles.map(r => <option key={r.role} value={r.role}>{isAr ? r.labelAr : r.labelEn}</option>)}</select>
            </section>
            <section className="grid grid-cols-2 gap-3 border-t border-slate-200 pt-4">
              <button onClick={() => { setAuthModalOpen(true); setMobileMenuOpen(false); }} className="rounded-xl border border-slate-300 px-3 py-4 font-black">{isAr ? "تسجيل الدخول" : "Sign in"}</button>
              <button onClick={() => { setEditorOpen(true); setMobileMenuOpen(false); }} className="rounded-xl border border-slate-300 px-3 py-4 font-black">{isAr ? "تخصيص القالب" : "Customize template"}</button>
              <button onClick={() => { onOpenStoreModal(); setMobileMenuOpen(false); }} className="rounded-xl border border-slate-300 px-3 py-4 font-black">{isAr ? "إنشاء متجر" : "Create store"}</button>
              <button onClick={() => { onOpenFormationModal(); setMobileMenuOpen(false); }} className="rounded-xl border border-slate-300 px-3 py-4 font-black">{isAr ? "تأسيس شركة" : "Form a company"}</button>
              <button onClick={toggleTheme} className="col-span-2 rounded-xl border border-slate-300 px-3 py-4 font-black">{isAr ? "الوضع الداكن" : "Dark mode"}</button>
            </section>
          </div>
        </div>
      )}
    </header>
  );
};
