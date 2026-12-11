/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useState } from 'react';
import { PublicPreviewShop } from './components/PublicPreviewShop.tsx';
import { validSlug } from './utils/preview-public-cart.mjs';
import { AppProvider, useApp } from './context/AppContext.tsx';
import { CustomizerProvider } from './context/CustomizerContext.tsx';
import { Header } from './components/Header.tsx';
import { LandingView } from './components/LandingView.tsx';
import { PortalView } from './components/PortalView.tsx';
import { PreviewWorkspaceView } from './components/PreviewWorkspaceView.tsx';
import { PreviewWorkspaceNav } from './components/PreviewWorkspaceNav.tsx';
import { WorkspaceNav } from './components/WorkspaceNav.tsx';
import { ServerCommerceView } from './components/ServerCommerceView.tsx';
import { FinancialAccountsView } from './components/FinancialAccountsView.tsx';
import { StaffPermissionsView } from './components/StaffPermissionsView.tsx';
import { OperationsView } from './components/OperationsView.tsx';
import { StoreBuilderView } from './components/StoreBuilderView.tsx';
import { BillingSubscriptionView } from './components/BillingSubscriptionView.tsx';
import { AdminView } from './components/AdminView.tsx';
import { TemplateHubView } from './components/TemplateHubView.tsx';
import { FormationWizardModal } from './components/FormationWizardModal.tsx';
import { NewStoreModal } from './components/NewStoreModal.tsx';
import { AIChatModal } from './components/AIChatModal.tsx';
import { AuthModal } from './components/AuthModal.tsx';
import { ResetPasswordView } from './components/ResetPasswordView.tsx';
import { EmailVerificationView } from './components/EmailVerificationView.tsx';
import { ContentEditorModal } from './components/ContentEditorModal.tsx';
import { Footer } from './components/Footer.tsx';
import { LocalBackupButton } from './components/LocalBackupButton.tsx';
import { CheckCircle } from 'lucide-react';
import { workspaceAccess, normalizedWorkspaceHash } from './utils/workspace-access.mjs';

const SERVER_COMMERCE_SECTIONS = new Set(['orders', 'inventory', 'discounts', 'shipping', 'domains', 'payments']);
const SERVER_OPERATION_SECTIONS = new Set(['analytics', 'services', 'formation', 'support', 'notifications', 'wallet']);
const readWorkspaceRoute = () => window.location.hash.match(/^#\/workspace\/([^?]+)/)?.[1] || 'overview';

const MainLayout: React.FC = () => {
  const { mode, toastMessage, language, workspaceStorageBlocked, legacyWorkspacePresent, authState, setMode, setAuthModalOpen, setAuthMode, setLanguage } = useApp();
  const access = workspaceAccess(authState, window.location.hostname);
  const isPreviewGuest = access === 'demo';
  const readEmailVerificationToken = () => {
    const prefix = '#/verify-email/';
    const value = window.location.hash.startsWith(prefix) ? window.location.hash.slice(prefix.length) : '';
    return value.length === 64 && [...value].every(char => '0123456789abcdefABCDEF'.includes(char)) ? value : '';
  };
  const readResetToken = () => {
    const prefix = '#/reset-password/';
    const value = window.location.hash.startsWith(prefix) ? window.location.hash.slice(prefix.length) : '';
    return value.length === 64 && [...value].every(char => '0123456789abcdefABCDEF'.includes(char)) ? value : '';
  };
  const [resetToken, setResetToken] = useState(readResetToken);
  const [emailVerificationToken, setEmailVerificationToken] = useState(readEmailVerificationToken);
  const [workspaceRoute, setWorkspaceRoute] = useState(readWorkspaceRoute);

  useEffect(() => {
    const path = window.location.pathname.replace(/\/+$/, '') || '/';
    const authRoutes: Record<string, 'login' | 'register' | 'recover'> = {
      '/login': 'login', '/signup': 'register', '/forgot-password': 'recover',
      '/studio': 'login', '/studio/login': 'login', '/studio/signup': 'register', '/studio/forgot-password': 'recover'
    };
    const authMode = authRoutes[path];
    if (!authMode || authState === 'checking') return;
    const hash = normalizedWorkspaceHash(window.location.hash);
    if (hash !== window.location.hash) window.history.replaceState(window.history.state, '', hash);
    setWorkspaceRoute(readWorkspaceRoute());
    setMode('portal');
    if (authState !== 'authenticated' && !isPreviewGuest) { setAuthMode(authMode); setAuthModalOpen(true); }
  }, [authState, isPreviewGuest, setMode, setAuthMode, setAuthModalOpen]);

  useEffect(() => {
    const syncResetRoute = () => { setResetToken(readResetToken()); setEmailVerificationToken(readEmailVerificationToken()); setWorkspaceRoute(readWorkspaceRoute()); };
    window.addEventListener('hashchange', syncResetRoute);
    window.addEventListener('popstate', syncResetRoute);
    return () => { window.removeEventListener('hashchange', syncResetRoute); window.removeEventListener('popstate', syncResetRoute); };
  }, []);

  const returnToLogin = () => { window.location.hash = '#/home'; setResetToken(''); setAuthMode('login'); setAuthModalOpen(true); };
  const [formationModalOpen, setFormationModalOpen] = useState(false);
  const [selectedStateCode, setSelectedStateCode] = useState<string>('WY');
  const [storeModalOpen, setStoreModalOpen] = useState(false);
  const [aiModalOpen, setAiModalOpen] = useState(false);
  const requestAccount = (requested: 'login' | 'register' = 'login') => { setMode('portal'); setAuthMode(requested); setAuthModalOpen(true); };
  const openStore = () => { if (isPreviewGuest) { window.location.assign('https://qabs-stores-intro-preview-20261210.httpsstagingqabs1store.workers.dev/'); return; } if (access !== 'allow') { requestAccount(); return; } setStoreModalOpen(true); };
  const handleOpenFormationWithState = (stateCode?: string) => { if (isPreviewGuest) { setMode('portal'); window.location.hash = '#/workspace/formation'; return; } if (access !== 'allow') { requestAccount(); return; } if (stateCode) setSelectedStateCode(stateCode); setFormationModalOpen(true); };
  if (resetToken) return <ResetPasswordView token={resetToken} onBackToLogin={returnToLogin} />;
  if (emailVerificationToken) return <EmailVerificationView token={emailVerificationToken} onBackToLogin={returnToLogin} />;
  const showServerCommerce = mode === 'portal' && SERVER_COMMERCE_SECTIONS.has(workspaceRoute);
  const showServerOperations = mode === 'portal' && SERVER_OPERATION_SECTIONS.has(workspaceRoute);

  return <div className="min-h-screen bg-[#F7FAFA] dark:bg-[#03131D] text-[#003E52] dark:text-slate-100 flex flex-col font-sans transition-colors selection:bg-[#00A896]/25 selection:text-[#003445] dark:selection:text-white">
    {toastMessage && <div className="fixed top-20 right-6 z-50 flex items-center gap-2.5 px-4 py-3 rounded-xl bg-white dark:bg-[#082030] border-2 border-[#00A896] text-[#003445] dark:text-white text-xs font-bold shadow-2xl animate-fade-in"><CheckCircle className="w-4 h-4 text-[#00A896] shrink-0" /><span>{toastMessage}</span></div>}
    {isPreviewGuest ? <header className="border-b border-[#e8e5dc] bg-white px-4 py-4 text-[#17283f] dark:border-slate-700 dark:bg-[#10212b] dark:text-white" dir={language==='ar'?'rtl':'ltr'}><div className="mx-auto flex max-w-7xl items-center justify-between gap-4"><div><strong className="text-lg">قبس <span className="text-sm">QABS</span></strong><p className="text-xs text-slate-500 dark:text-slate-300">{language==='ar'?'لوحة المتاجر التجريبية':'Store sandbox'}</p></div><button type="button" className="min-h-11 rounded-lg border border-slate-300 px-4 font-bold" onClick={()=>setLanguage(language==='ar'?'en':'ar')}>{language==='ar'?'EN':'العربية'}</button></div></header> : <Header onOpenFormationModal={() => handleOpenFormationWithState()} onOpenStoreModal={openStore} />}
    {authState === 'authenticated' && legacyWorkspacePresent && <div role="status" className="bg-amber-100 text-amber-950 px-4 py-3 text-sm font-bold">{language === 'ar' ? 'توجد بيانات تجريبية قديمة مشتركة على هذا المتصفح. بقيت محفوظة ولم تُنقل إلى حسابك لأن ملكيتها غير مؤكدة. لا تمسح بيانات المتصفح.' : 'Older shared demo data remains on this browser. It was not moved to your account because its owner is unknown. Do not clear browser data.'}</div>}
    {workspaceStorageBlocked && <div role="alert" className="bg-amber-100 text-amber-950 px-4 py-3 text-sm font-bold">{language === 'ar' ? 'تعذّر حفظ البيانات المحلية بأمان أو تغيّرت في تبويب آخر. توقّف الحفظ والاستعادة لحماية النسخة الأصلية. لا تمسح بيانات المتصفح؛ التغييرات الحالية غير محفوظة.' : 'Local data could not be saved safely or changed in another tab. Saving and restore are paused to protect the original. Do not clear browser data; current changes are not saved.'}</div>}
    <main className="flex-1">
      {mode === 'landing' && <LandingView onOpenFormationModal={handleOpenFormationWithState} onOpenStoreModal={openStore} onOpenAIModal={() => setAiModalOpen(true)} />}
      {mode !== 'landing' && access !== 'allow' && !isPreviewGuest && <section className="max-w-xl mx-auto my-16 p-8 rounded-2xl border border-slate-200 bg-white dark:bg-[#082030] dark:border-cyan-950 text-center" aria-live="polite">
        {access === 'checking' ? <p>{language === 'ar' ? 'جارٍ التحقق من الجلسة...' : 'Checking your session...'}</p> : access === 'unavailable' ? <><h1 className="text-xl font-bold">{language === 'ar' ? 'تعذّر التحقق من الجلسة' : 'Session verification unavailable'}</h1><p className="mt-3">{language === 'ar' ? 'أعد المحاولة قبل فتح لوحة التحكم.' : 'Try again before opening your dashboard.'}</p><button type="button" className="mt-5 px-5 py-2 rounded-lg bg-[#003E52] text-white" onClick={() => window.location.reload()}>{language === 'ar' ? 'إعادة المحاولة' : 'Retry'}</button></> : <><h1 className="text-xl font-bold">{language === 'ar' ? 'سجّل الدخول إلى قبس' : 'Sign in to QABS'}</h1><p className="mt-3">{language === 'ar' ? 'أنشئ حسابًا أو سجّل الدخول قبل الوصول إلى لوحة التحكم.' : 'Create an account or sign in before opening your dashboard.'}</p><div className="mt-5 flex flex-wrap gap-3 justify-center"><button type="button" className="px-5 py-2 rounded-lg bg-[#003E52] text-white" onClick={() => requestAccount('login')}>{language === 'ar' ? 'تسجيل الدخول' : 'Sign in'}</button><button type="button" className="px-5 py-2 rounded-lg border border-[#003E52]" onClick={() => requestAccount('register')}>{language === 'ar' ? 'إنشاء حساب' : 'Create account'}</button></div></>}
      </section>}
      {isPreviewGuest && mode !== 'landing' && <div dir={language==='ar'?'rtl':'ltr'} className="mx-auto grid max-w-7xl grid-cols-[minmax(0,1fr)] gap-4 px-4 py-6 md:grid-cols-[230px_minmax(0,1fr)] md:gap-6 md:px-8"><PreviewWorkspaceNav section={mode === 'portal' ? workspaceRoute : 'overview'} /><div className="min-w-0"><PreviewWorkspaceView section={mode === 'portal' ? workspaceRoute : 'overview'} /></div></div>}
      {access === 'allow' && mode === 'portal' && <div className="qabs-portal-shell"><WorkspaceNav /><div className="qabs-portal-content">{workspaceRoute === 'payments' ? <FinancialAccountsView /> : workspaceRoute === 'settings' ? <StaffPermissionsView /> : showServerOperations ? <OperationsView section={workspaceRoute as 'analytics' | 'services' | 'formation' | 'support' | 'notifications' | 'wallet'} /> : showServerCommerce ? <ServerCommerceView section={workspaceRoute as 'orders' | 'inventory' | 'discounts' | 'shipping' | 'domains'} /> : <PortalView onOpenFormationModal={() => handleOpenFormationWithState()} onOpenStoreModal={openStore} />}</div></div>}
      {access === 'allow' && mode === 'store_builder' && <StoreBuilderView onOpenStoreModal={openStore} />}
      {access === 'allow' && mode === 'billing' && <BillingSubscriptionView />}
      {access === 'allow' && mode === 'admin' && <AdminView />}
      {access === 'allow' && mode === 'template_hub' && <TemplateHubView />}
    </main>
    {!isPreviewGuest && <Footer />}
    <FormationWizardModal isOpen={access === 'allow' && formationModalOpen} onClose={() => setFormationModalOpen(false)} initialStateCode={selectedStateCode} />
    <NewStoreModal isOpen={access === 'allow' && storeModalOpen} onClose={() => setStoreModalOpen(false)} />
    <AIChatModal isOpen={aiModalOpen} onClose={() => setAiModalOpen(false)} />
    <AuthModal /><ContentEditorModal />{!isPreviewGuest && <LocalBackupButton />}
  </div>;
};

export default function App() {
  const [hash,setHash] = useState(window.location.hash);
  useEffect(() => { const onHash = () => setHash(window.location.hash); window.addEventListener('hashchange',onHash); return () => window.removeEventListener('hashchange',onHash); }, []);
  const match = hash.match(/^#\/shop\/([^/?#]+)$/);
  if (window.location.hostname === 'qabs-portal-ui-preview-20261204.httpsstagingqabs1store.workers.dev' && match && validSlug(match[1])) return <PublicPreviewShop key={match[1]} slug={match[1]} />;
  return <AppProvider><CustomizerProvider><MainLayout /></CustomizerProvider></AppProvider>;
}

