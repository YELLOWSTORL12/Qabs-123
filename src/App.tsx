/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useState } from 'react';
import { AppProvider, useApp } from './context/AppContext.tsx';
import { CustomizerProvider } from './context/CustomizerContext.tsx';
import { Header } from './components/Header.tsx';
import { LandingView } from './components/LandingView.tsx';
import { PortalView } from './components/PortalView.tsx';
import { StoreBuilderView } from './components/StoreBuilderView.tsx';
import { BillingComingSoon } from './components/BillingComingSoon.tsx';
import { AdminView } from './components/AdminView.tsx';
import { TemplateHubView } from './components/TemplateHubView.tsx';
import { FormationWizardModal } from './components/FormationWizardModal.tsx';
import { NewStoreModal } from './components/NewStoreModal.tsx';
import { AIChatModal } from './components/AIChatModal.tsx';
import { AuthModal } from './components/AuthModal.tsx';
import { ResetPasswordView } from './components/ResetPasswordView.tsx';
import { VerifyEmailView } from './components/VerifyEmailView.tsx';
import { ContentEditorModal } from './components/ContentEditorModal.tsx';
import { Footer } from './components/Footer.tsx';
import { LocalBackupButton } from './components/LocalBackupButton.tsx';
import { CheckCircle } from 'lucide-react';

const MainLayout: React.FC = () => {
  const { mode, toastMessage, language, workspaceStorageBlocked, setMode, setAuthModalOpen, setAuthMode, user } = useApp();
  const readResetToken = () => {
    const prefix = '#/reset-password/';
    const value = window.location.hash.startsWith(prefix) ? window.location.hash.slice(prefix.length) : '';
    return value.length === 64 && [...value].every(char => '0123456789abcdefABCDEF'.includes(char)) ? value : '';
  };
  const readVerifyToken = () => {
    const prefix = '#/verify-email/';
    const value = window.location.hash.startsWith(prefix) ? window.location.hash.slice(prefix.length) : '';
    return /^[a-f0-9]{64}$/i.test(value) ? value : '';
  };
  const [resetToken, setResetToken] = useState(readResetToken);
  const [verifyToken, setVerifyToken] = useState(readVerifyToken);

  // Deep links must open the matching authentication screen; otherwise /login
  // renders the public showcase with a closed modal and appears non-functional.
  useEffect(() => {
    const path = window.location.pathname.replace(/\/+$/, '') || '/';
    const authRoutes: Record<string, 'login' | 'register' | 'recover'> = {
      '/login': 'login',
      '/signup': 'register',
      '/forgot-password': 'recover',
      '/studio/login': 'login',
      '/studio/signup': 'register',
      '/studio/forgot-password': 'recover'
    };
    if (path === '/workspace') {
      setMode('portal');
      return;
    }
    const authMode = authRoutes[path];
    if (!authMode) return;
    setMode('portal');
    setAuthMode(authMode);
    setAuthModalOpen(true);
  }, [setMode, setAuthMode, setAuthModalOpen]);

  useEffect(() => {
    const syncAuthRoutes = () => { setResetToken(readResetToken()); setVerifyToken(readVerifyToken()); };
    window.addEventListener('hashchange', syncAuthRoutes);
    return () => window.removeEventListener('hashchange', syncAuthRoutes);
  }, []);

  const returnToLogin = () => {
    window.location.hash = '#/home';
    setResetToken('');
    setAuthMode('login');
    setAuthModalOpen(true);
  };

  const [formationModalOpen, setFormationModalOpen] = useState(false);
  const [selectedStateCode, setSelectedStateCode] = useState<string>('WY');
  const [storeModalOpen, setStoreModalOpen] = useState(false);
  const [aiModalOpen, setAiModalOpen] = useState(false);

  const isAuthenticated = Boolean(user.id && user.id !== 'guest');
  const openStoreModal = () => {
    if (!isAuthenticated) {
      setAuthMode('login');
      setAuthModalOpen(true);
      return;
    }
    setStoreModalOpen(true);
  };

  const handleOpenFormationWithState = (stateCode?: string) => {
    if (!isAuthenticated) {
      setAuthMode('login');
      setAuthModalOpen(true);
      return;
    }
    if (stateCode) {
      setSelectedStateCode(stateCode);
    }
    setFormationModalOpen(true);
  };

  if (verifyToken) return <VerifyEmailView token={verifyToken} />;
  if (resetToken) return <ResetPasswordView token={resetToken} onBackToLogin={returnToLogin} />;

  return (
    <div className="min-h-screen bg-[#F7FAFA] dark:bg-[#03131D] text-[#003E52] dark:text-slate-100 flex flex-col font-sans transition-colors selection:bg-[#00A896]/25 selection:text-[#003445] dark:selection:text-white">
      {/* Toast Notification Banner */}
      {toastMessage && (
        <div className="fixed top-20 right-6 z-50 flex items-center gap-2.5 px-4 py-3 rounded-xl bg-white dark:bg-[#082030] border-2 border-[#00A896] text-[#003445] dark:text-white text-xs font-bold shadow-2xl animate-fade-in">
          <CheckCircle className="w-4 h-4 text-[#00A896] shrink-0" />
          <span>{toastMessage}</span>
        </div>
      )}

      <Header
        onOpenFormationModal={() => handleOpenFormationWithState()}
        onOpenStoreModal={openStoreModal}
      />

      {workspaceStorageBlocked && (
        <div role="alert" className="bg-amber-100 text-amber-950 px-4 py-3 text-sm font-bold">
          {language === 'ar'
            ? 'تعذّر حفظ البيانات المحلية بأمان أو تغيّرت في تبويب آخر. توقّف الحفظ والاستعادة لحماية النسخة الأصلية. لا تمسح بيانات المتصفح؛ التغييرات الحالية غير محفوظة.'
            : 'Local data could not be saved safely or changed in another tab. Saving and restore are paused to protect the original. Do not clear browser data; current changes are not saved.'}
        </div>
      )}

      <main className="flex-1">
        {mode === 'landing' && (
          <LandingView
            onOpenFormationModal={handleOpenFormationWithState}
            onOpenStoreModal={openStoreModal}
            onOpenAIModal={() => setAiModalOpen(true)}
          />
        )}

        {mode !== 'landing' && !isAuthenticated && (
          <section className="min-h-[65vh] flex items-center justify-center px-4 py-16 bg-[#F7FAFA] dark:bg-[#03131D]">
            <div className="max-w-xl w-full rounded-3xl border border-amber-300/70 bg-white dark:bg-[#082030] p-8 sm:p-10 text-center shadow-xl">
              <div className="mx-auto mb-5 w-14 h-14 rounded-2xl bg-amber-100 text-amber-800 flex items-center justify-center text-2xl">🔒</div>
              <h1 className="text-xl sm:text-2xl font-black text-[#004457] dark:text-white">
                {language === 'ar' ? 'تسجيل الدخول مطلوب' : 'Sign-in required'}
              </h1>
              <p className="mt-3 text-sm leading-7 text-slate-600 dark:text-slate-300">
                {language === 'ar'
                  ? 'تتطلب مساحة عمل قبس جلسة دخول موثّقة من الخادم. تبقى أدوات المتاجر والفوترة والإدارة مخفية حتى تسجيل الدخول؛ لا نعرض بيانات تجريبية للزوار.'
                  : 'QABS Workspace requires a server-verified session. Store, billing, and administration tools stay hidden until sign-in; demo data is not shown to visitors.'}
              </p>
              <button
                type="button"
                onClick={() => { setAuthMode('login'); setAuthModalOpen(true); }}
                className="mt-6 inline-flex items-center justify-center rounded-xl px-6 py-3 text-sm font-black text-white bg-gradient-to-r from-[#004457] to-[#00A896] hover:opacity-95"
              >
                {language === 'ar' ? 'تسجيل الدخول' : 'Sign in'}
              </button>
            </div>
          </section>
        )}

        {mode === 'portal' && isAuthenticated && (
          <PortalView
            onOpenFormationModal={() => handleOpenFormationWithState()}
            onOpenStoreModal={openStoreModal}
          />
        )}

        {mode === 'store_builder' && isAuthenticated && (
          <StoreBuilderView onOpenStoreModal={openStoreModal} />
        )}

        {mode === 'billing' && isAuthenticated && <BillingComingSoon isArabic={language === 'ar'} />}
        {mode === 'admin' && isAuthenticated && <AdminView />}
        {mode === 'template_hub' && isAuthenticated && <TemplateHubView />}
      </main>

      <Footer />

      <FormationWizardModal
        isOpen={formationModalOpen}
        onClose={() => setFormationModalOpen(false)}
        initialStateCode={selectedStateCode}
      />

      <NewStoreModal
        isOpen={storeModalOpen}
        onClose={() => setStoreModalOpen(false)}
      />

      <AIChatModal
        isOpen={aiModalOpen}
        onClose={() => setAiModalOpen(false)}
      />

      <AuthModal />
      <ContentEditorModal />

      {/* Offline-first data portability: exports locally without external services. */}
      <LocalBackupButton />
    </div>
  );
};

export default function App() {
  return (
    <AppProvider>
      <CustomizerProvider>
        <MainLayout />
      </CustomizerProvider>
    </AppProvider>
  );
}
