import React from 'react';
import { Download, ShieldCheck } from 'lucide-react';
import { useApp } from '../context/AppContext.tsx';

/**
 * Browser-only export for the local demonstration workspace.
 * This intentionally makes no network request and does not include credentials.
 */
export const LocalBackupButton: React.FC = () => {
  const {
    language,
    user,
    companies,
    stores,
    products,
    orders,
    customers,
    discounts,
    shippingZones,
    storePages,
    storeApps,
    storeTemplates,
    banking,
    tickets,
    staff,
    auditLogs,
    subscription,
    invoices,
    commissions,
    refunds
  } = useApp();

  const isAr = language === 'ar';

  const exportBackup = () => {
    const backup = {
      format: 'qabs-local-workspace-backup',
      schemaVersion: 1,
      exportedAt: new Date().toISOString(),
      scope: 'browser-demo-data',
      notice: 'Local export only. This file contains workspace records but no passwords, API keys, bank account details, or payment credentials.',
      profile: {
        id: user.id,
        name: user.name,
        email: user.email,
        role: user.role,
        companyName: user.companyName
      },
      data: {
        companies,
        stores,
        products,
        orders,
        customers,
        discounts,
        shippingZones,
        storePages,
        storeApps,
        storeTemplates,

        tickets,
        staff,
        auditLogs,
        subscription,
        invoices,
        commissions,
        refunds
      }
    };

    const blob = new Blob([JSON.stringify(backup, null, 2)], {
      type: 'application/json;charset=utf-8'
    });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    const date = new Date().toISOString().slice(0, 10);
    anchor.href = url;
    anchor.download = `qabs-local-backup-${date}.json`;
    anchor.style.display = 'none';
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  return (
    <button
      type="button"
      onClick={exportBackup}
      title={isAr ? 'تنزيل نسخة احتياطية محلية' : 'Download a local backup'}
      aria-label={isAr ? 'تنزيل نسخة احتياطية محلية لبيانات مساحة العمل' : 'Download local workspace backup'}
      className="fixed bottom-5 left-5 z-40 inline-flex items-center gap-2 rounded-xl border border-[#D4AF37]/40 bg-[#03131D] px-3.5 py-2.5 text-xs font-bold text-[#F3E5AB] shadow-xl transition hover:border-[#D4AF37] hover:bg-[#082030] focus:outline-none focus:ring-2 focus:ring-[#D4AF37] focus:ring-offset-2 focus:ring-offset-[#03131D]"
    >
      <Download className="h-4 w-4" />
      <span>{isAr ? 'نسخة احتياطية' : 'Local backup'}</span>
      <ShieldCheck className="h-3.5 w-3.5 text-emerald-400" />
    </button>
  );
};
