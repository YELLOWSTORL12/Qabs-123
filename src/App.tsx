/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useState } from 'react';
import { AppProvider, useApp } from './context/AppContext.tsx';
import { CustomizerProvider } from './context/CustomizerContext.tsx';
import { Header } from './components/Header.tsx';
import { PreviewStatusBanner } from './components/PreviewStatusBanner.tsx';
import { LandingView } from './components/LandingView.tsx';
import { PortalView } from './components/PortalView.tsx';
import { StoreBuilderView } from './components/StoreBuilderView.tsx';
import { BillingSubscriptionView } from './components/BillingSubscriptionView.tsx';
import { AdminView } from './components/AdminView.tsx';
import { TemplateHubView } from './components/TemplateHubView.tsx';
import { FormationWizardModal } from './components/FormationWizardModal.tsx';
import { NewStoreModal } from './components/NewStoreModal.tsx';
import { AIChatModal } from './components/AIChatModal.tsx';
import { AuthModal } from './components/AuthModal.tsx';
import { ResetPasswordView } from './components/ResetPasswordView.tsx';
import { ContentEditorModal } from './components/ContentEditorModal.tsx';
import { Footer } from './components/Footer.tsx';
import { LocalBackupButton } from './components/LocalBackupButton.tsx';
import { canAccessAdmin, requiresAuthenticatedWorkspace } from './utils/workspace-access.mjs';
import { CheckCircle } from 'lucide-react';

const MainLayout: React.FC = () => {
  const { mode, toastMessage, language, workspaceStorageBlocked, authStatus, user, setMode, setAuthModalOpen, setAuthMode } = useApp();
  const readResetToken = () => {
    const prefix = '#/reset-password/';
    const value = window.location.hash.startsWith(prefix) ? window.location.hash.slice(prefix.length) : '';
    return value.length === 64 && [...value].every(char => '0123456789abcdefABCDEF'.includes(char)) ? value : '';
  };
  const [resetToken, setResetToken] = useState(readResetToken);

  // Workspace deep links are supported as both /workspace/... and #/workspace/... routes.
  useEffect(() => {
    let path = window.location.pathname || '/';
    while (path.length > 1 && path.endsWith('/')) path = path.slice(0, -1);
    const pathParts = path.split('/');
    const routeTab = pathParts[1] === 'workspace' ? pathParts[2] : '';
    const validTabs = ['stores', 'create-store', 'overview', 'design', 'pages', 'products', 'inventory', 'orders', 'customers', 'discounts', 'payments', 'shipping', 'domains', 'apps', 'analytics', 'settings', 'formation'];
    const hashMatch = window.location.hash.startsWith('#/workspace/');
    if (pathParts.length === 3 && validTabs.includes(routeTab) && !hashMatch) {
      window.history.replaceState({ qabsWorkspace: routeTab }, '', '#/workspace/' + routeTab);
      setMode('portal');
      return;
    }
    if (hashMatch) setMode('portal');
  }, [setMode]);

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
    if (authStatus === 'unauthenticated' && requiresAuthenticatedWorkspace(mode)) {
      setAuthMode('login');
      setAuthModalOpen(true);
    }
  }, [authStatus, mode, setAuthMode, setAuthModalOpen]);

  useEffect(() => {
    const syncResetRoute = () => setResetToken(readResetToken());
    window.addEventListener('hashchange', syncResetRoute);
    return () => window.removeEventListener('hashchange', syncResetRoute);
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

  const handleOpenFormationWithState = (stateCode?: string) => {
    if (stateCode) {
      setSelectedStateCode(stateCode);
    }
    setFormationModalOpen(true);
  };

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

      {/* Header */}
      <Header
        onOpenFormationModal={() => handleOpenFormationWithState()}
        onOpenStoreModal={() => setStoreModalOpen(true)}
      />

      {/* Visible, truthful release state for the showcase and dashboard */}
      <PreviewStatusBanner />
      {workspaceStorageBlocked && (
        <div role="alert" className="bg-amber-100 text-amber-950 px-4 py-3 text-sm font-bold">
          {language === 'ar'
            ? 'تعذّر حفظ البيانات المحلية بأمان أو تغيّرت في تبويب آخر. توقّف الحفظ والاستعادة لحماية النسخة الأصلية. لا تمسح بيانات المتصفح؛ التغييرات الحالية غير محفوظة.'
            : 'Local data could not be saved safely or changed in another tab. Saving and restore are paused to protect the original. Do not clear browser data; current changes are not saved.'}
        </div>
      )}

      {/* Main View Router */}
      <main className="flex-1">
        {requiresAuthenticatedWorkspace(mode) && authStatus !== 'authenticated' ? (
          <section className="mx-auto my-16 max-w-xl rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-sm dark:border-slate-700 dark:bg-slate-900" aria-live="polite">
            <h1 className="mb-3 text-2xl font-bold">{authStatus === 'checking' ? (language === 'ar' ? 'جارٍ التحقق من جلسة الدخول…' : 'Checking your session…') : (language === 'ar' ? 'يلزم تسجيل الدخول' : 'Sign in required')}</h1>
            <p className="mb-6 text-sm text-slate-600 dark:text-slate-300">{authStatus === 'checking' ? (language === 'ar' ? 'لن نعرض بيانات مساحة العمل قبل التحقق من الخادم.' : 'Workspace data stays hidden until the server verifies your session.') : (language === 'ar' ? 'سجّل الدخول بحسابك للوصول إلى مساحة العمل.' : 'Sign in with your account to access the workspace.')}</p>
            {authStatus === 'unauthenticated' && <button type="button" onClick={() => { setAuthMode('login'); setAuthModalOpen(true); }} className="rounded-xl bg-[#0B2A43] px-6 py-3 font-bold text-white">{language === 'ar' ? 'تسجيل الدخول' : 'Sign in'}</button>}
          </section>
        ) : mode === 'admin' && !canAccessAdmin(user.role) ? (
          <section className="mx-auto my-16 max-w-xl rounded-2xl border border-amber-300 bg-amber-50 p-8 text-center text-amber-950" role="alert">
            <h1 className="text-2xl font-bold">{language === 'ar' ? 'غير مصرح' : 'Access denied'}</h1>
            <p className="mt-2">{language === 'ar' ? 'هذا القسم مخصص لحسابات الإدارة العليا المعتمدة.' : 'This area is restricted to authorized super administrators.'}</p>
          </section>
        ) : (
          <>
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

        {mode === 'billing' && (
          <BillingSubscriptionView />
        )}

        {mode === 'admin' && (
          <AdminView />
        )}

        {mode === 'template_hub' && (
          <TemplateHubView />
        )}
          </>
        )}
      </main>

      {/* Footer */}
      <Footer />

      {/* Global Modals */}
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
