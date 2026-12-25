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
import { WorkspaceNav } from './components/WorkspaceNav.tsx';
import { ServerCommerceView } from './components/ServerCommerceView.tsx';
import { FinancialAccountsView } from './components/FinancialAccountsView.tsx';
import { StaffPermissionsView } from './components/StaffPermissionsView.tsx';
import { OperationsView } from './components/OperationsView.tsx';
import { StoreBuilderView } from './components/StoreBuilderView.tsx';
import { BillingComingSoon } from './components/BillingComingSoon.tsx';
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

const SERVER_COMMERCE_SECTIONS = new Set(['orders', 'inventory', 'discounts', 'shipping', 'domains', 'payments']);
const SERVER_OPERATION_SECTIONS = new Set(['analytics', 'services', 'formation', 'support', 'notifications', 'wallet']);
const readWorkspaceRoute = () => window.location.hash.match(/^#\/workspace\/([^?]+)/)?.[1] || 'overview';

const MainLayout: React.FC = () => {
  const { mode, toastMessage, language, workspaceStorageBlocked, setMode, setAuthModalOpen, setAuthMode } = useApp();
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
    if (!authMode) return;
    setMode('portal'); setAuthMode(authMode); setAuthModalOpen(true);
  }, [setMode, setAuthMode, setAuthModalOpen]);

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
  const handleOpenFormationWithState = (stateCode?: string) => { if (stateCode) setSelectedStateCode(stateCode); setFormationModalOpen(true); };
  if (resetToken) return <ResetPasswordView token={resetToken} onBackToLogin={returnToLogin} />;
  if (emailVerificationToken) return <EmailVerificationView token={emailVerificationToken} onBackToLogin={returnToLogin} />;
  const showServerCommerce = mode === 'portal' && SERVER_COMMERCE_SECTIONS.has(workspaceRoute);
  const showServerOperations = mode === 'portal' && SERVER_OPERATION_SECTIONS.has(workspaceRoute);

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

      {mode === 'portal' && <div className="qabs-portal-shell"><WorkspaceNav /><div className="qabs-portal-content">{workspaceRoute === 'payments' ? <FinancialAccountsView /> : workspaceRoute === 'settings' ? <StaffPermissionsView /> : showServerOperations ? <OperationsView section={workspaceRoute as 'analytics' | 'services' | 'formation' | 'support' | 'notifications' | 'wallet'} /> : showServerCommerce ? <ServerCommerceView section={workspaceRoute as 'orders' | 'inventory' | 'discounts' | 'shipping' | 'domains'} /> : <PortalView onOpenFormationModal={() => handleOpenFormationWithState()} onOpenStoreModal={() => setStoreModalOpen(true)} />}</div></div>}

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

export default function App() { return <AppProvider><CustomizerProvider><MainLayout /></CustomizerProvider></AppProvider>; }
