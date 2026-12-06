import React, { useRef, useState } from 'react';
import { Download, ShieldCheck, Upload } from 'lucide-react';
import { useApp } from '../context/AppContext.tsx';

/**
 * Browser-only export for the local demonstration workspace.
 * This intentionally makes no network request and does not include credentials.
 */
export const LocalBackupButton: React.FC = () => {
  const {
    language,
    workspaceStorageBlocked,
    verifyLocalWorkspaceUnchanged,
    activeStoreId,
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
    refunds,
    user
  } = useApp();

  const isAr = language === 'ar';
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [isRestoring, setIsRestoring] = useState(false);

  // This browser-only backup contains workspace-wide local demo data; expose it only to platform admins.
  if (!user.id || user.id === 'guest' || !['admin', 'super_admin'].includes(user.role)) return null;

  const exportBackup = () => {
    if (!verifyLocalWorkspaceUnchanged()) return false;
    const backup = {
      format: 'qabs-local-workspace-backup',
      schemaVersion: 1,
      exportedAt: new Date().toISOString(),
      scope: 'browser-demo-data',
      notice: 'Local export only. This file contains workspace records but no passwords, API keys, bank account details, or payment credentials.',
      data: {
        companies,
        stores,
        activeStoreId,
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
    return true;
  };

  const restoreBackup = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) {
      window.alert(isAr ? 'حجم الملف يتجاوز الحد المسموح (5MB).' : 'Backup file exceeds the 5MB limit.');
      return;
    }

    setIsRestoring(true);
    try {
      const parsed: unknown = JSON.parse(await file.text());
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw new Error('invalid');
      const backup = parsed as { format?: string; schemaVersion?: number; data?: Record<string, unknown> };
      const requiredArrays = [
        'companies', 'stores', 'products', 'orders', 'customers', 'discounts',
        'shippingZones', 'storePages', 'storeApps', 'storeTemplates', 'tickets',
        'staff', 'auditLogs', 'invoices', 'commissions', 'refunds'
      ];
      if (backup.format !== 'qabs-local-workspace-backup' || backup.schemaVersion !== 1 ||
          !backup.data || typeof backup.data !== 'object' ||
          typeof backup.data.activeStoreId !== 'string' ||
          requiredArrays.some(key => {
            const rows = backup.data?.[key];
            return !Array.isArray(rows) || rows.length > 50000 ||
              rows.some((row: unknown) => !row || typeof row !== 'object' || Array.isArray(row));
          }) ||
          !backup.data.subscription || typeof backup.data.subscription !== 'object' ||
          Array.isArray(backup.data.subscription)) {
        throw new Error('invalid');
      }

      const accepted = window.confirm(isAr
        ? 'سيتم حفظ نسخة من بيانات هذا المتصفح أولاً، ثم استبدال بيانات مساحة العمل بالنسخة المختارة وإعادة تحميل الصفحة. هل تريد المتابعة؟'
        : 'The current browser workspace will be backed up first, then replaced by this file and the page reloaded. Continue?');
      if (!accepted) return;

      // A stale tab must not replace another tab's or an unreadable workspace.
      if (!verifyLocalWorkspaceUnchanged()) throw new Error('workspace_changed');
      // Preserve the current in-memory workspace as a downloadable file before replacing local data.
      if (!exportBackup()) throw new Error('workspace_changed');
      // Copy only the supported schema keys; never import arbitrary or sensitive fields.
      const nextState = {
        schemaVersion: 1,
        activeStoreId: backup.data.activeStoreId,
        companies: backup.data.companies,
        stores: backup.data.stores,
        products: backup.data.products,
        orders: backup.data.orders,
        customers: backup.data.customers,
        discounts: backup.data.discounts,
        shippingZones: backup.data.shippingZones,
        storePages: backup.data.storePages,
        storeApps: backup.data.storeApps,
        storeTemplates: backup.data.storeTemplates,
        tickets: backup.data.tickets,
        staff: backup.data.staff,
        auditLogs: backup.data.auditLogs,
        subscription: backup.data.subscription,
        invoices: backup.data.invoices,
        commissions: backup.data.commissions,
        refunds: backup.data.refunds
      };
      localStorage.setItem('qabs_workspace_data_v1', JSON.stringify(nextState));
      window.setTimeout(() => window.location.reload(), 700);
    } catch {
      window.alert(isAr
        ? 'تعذر استعادة الملف. تأكد أنه نسخة قبس محلية سليمة بالإصدار 1.'
        : 'Restore failed. Select a valid QABS local backup (schema version 1).');
    } finally {
      setIsRestoring(false);
    }
  };

  return (
    <div className="fixed bottom-5 left-5 z-40 flex items-center gap-2">
      <button
        type="button"
        disabled={workspaceStorageBlocked}
        onClick={exportBackup}
        title={isAr ? 'تنزيل نسخة احتياطية محلية' : 'Download a local backup'}
        aria-label={isAr ? 'تنزيل نسخة احتياطية محلية لبيانات مساحة العمل' : 'Download local workspace backup'}
        className="inline-flex items-center gap-2 rounded-xl border border-[#D4AF37]/40 bg-[#03131D] px-3.5 py-2.5 text-xs font-bold text-[#F3E5AB] shadow-xl transition hover:border-[#D4AF37] hover:bg-[#082030] focus:outline-none focus:ring-2 focus:ring-[#D4AF37] focus:ring-offset-2 focus:ring-offset-[#03131D]"
      >
        <Download className="h-4 w-4" />
        <span>{isAr ? 'نسخة احتياطية' : 'Backup'}</span>
        <ShieldCheck className="h-3.5 w-3.5 text-emerald-400" />
      </button>
      <button
        type="button"
        onClick={() => fileInputRef.current?.click()}
        disabled={isRestoring || workspaceStorageBlocked}
        title={isAr ? 'استعادة نسخة محلية' : 'Restore a local backup'}
        className="inline-flex items-center gap-2 rounded-xl border border-emerald-500/30 bg-[#03131D] px-3.5 py-2.5 text-xs font-bold text-emerald-300 shadow-xl transition hover:border-emerald-400 disabled:opacity-60"
      >
        <Upload className="h-4 w-4" />
        <span>{isRestoring ? (isAr ? 'جارٍ الاستعادة…' : 'Restoring…') : (isAr ? 'استعادة' : 'Restore')}</span>
      </button>
      <input ref={fileInputRef} type="file" accept="application/json,.json" className="hidden" onChange={restoreBackup} />
    </div>
  );
};
