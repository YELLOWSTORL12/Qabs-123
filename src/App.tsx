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
import { parseAuthAction } from './services/authLinks.mjs';
import { ContentEditorModal } from './components/ContentEditorModal.tsx';
import { Footer } from './components/Footer.tsx';
import { LocalBackupButton } from './components/LocalBackupButton.tsx';
import { AdminDashboardPreview } from './components/AdminDashboardPreview.tsx';
import { CheckCircle } from 'lucide-react';

const MainLayout: React.FC = () => {
  const { mode, toastMessage, language, workspaceStorageBlocked, setMode, setAuthModalOpen, setAuthMode } = useApp();
  const [authAction, setAuthAction] = useState(() => parseAuthAction(window.location.hash));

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
    const authMode = authRoutes[path];
    if (!authMode) return;
    setMode('portal');
    setAuthMode(authMode);
    setAuthModalOpen(true);
  }, [setMode, setAuthMode, setAuthModalOpen]);

  useEffect(() => {
    const syncAuthRoute = () => setAuthAction(parseAuthAction(window.location.hash));
    window.addEventListener('hashchange', syncAuthRoute);
    return () => window.removeEventListener('hashchange', syncAuthRoute);
  }, []);

  const returnToLogin = () => {
    window.location.hash = '#/home';
    setAuthAction(null);
    setAuthMode('login');
    setAuthModalOpen(true);
  };

  const [formationModalOpen, setFormationModalOpen] = useState(false);
  const [selectedStateCode, setSelectedStateCode] = useState<string>('WY');
  const [storeModalOpen, setStoreModalOpen] = useState(false);
  const [aiModalOpen, setAiModalOpen] = useState(false);

  const handleOpenFormationWithState = (stateCode?: string) => {
    if (stateCode) {
      setSelectedStateCode(stateCode);
    }
    setFormationModalOpen(true);
  };

  if (window.location.pathname === '/admin-preview' || window.location.hash === '#/admin-preview') return <AdminDashboardPreview />;

  if (authAction?.type === 'reset') return <ResetPasswordView token={authAction.token} onBackToLogin={returnToLogin} />;
  if (authAction?.type === 'verify') return <VerifyEmailView token={authAction.token} onBackToLogin={returnToLogin} />;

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
        onOpenStoreModal={() => setStoreModalOpen(true)}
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
            onOpenStoreModal={() => setStoreModalOpen(true)}
            onOpenAIModal={() => setAiModalOpen(true)}
          />
        )}

        {mode === 'portal' && (
          <PortalView
            onOpenFormationModal={() => handleOpenFormationWithState()}
            onOpenStoreModal={() => setStoreModalOpen(true)}
          />
        )}

        {mode === 'store_builder' && (
          <StoreBuilderView
            onOpenStoreModal={() => setStoreModalOpen(true)}
          />
        )}

        {mode === 'billing' && <BillingComingSoon isArabic={language === 'ar'} />}

        {mode === 'admin' && (
          <AdminView />
        )}

        {mode === 'template_hub' && (
          <TemplateHubView />
        )}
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
