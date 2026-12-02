import { inspectLocalWorkspace, isLocalSnapshotCurrent, writeLocalSnapshot } from '../utils/local-workspace-guard.mjs';
import React, { createContext, useContext, useState, useEffect, useRef } from 'react';
import { createStudioApi, mapServerRole } from '../services/studioApi.mjs';
import { createDraftSlug, mapServerStoreDrafts } from '../utils/server-store-drafts.mjs';

const studioApi = createStudioApi();
import {
  Language,
  AppMode,
  UserProfile,
  CompanyFormation,
  StoreInstance,
  StoreProduct,
  StoreOrder,
  BankingAccount,
  SupportTicket,
  StaffMember,
  AuditLogItem,
  UserRole,
  UserSubscription,
  Invoice,
  CommissionRecord,
  RefundRecord,
  StoreCustomer,
  StoreDiscount,
  StoreShippingZone,
  StorePageItem,
  StoreAppAddon,
  StoreTemplatePreset,
  StoreSectionBlock
} from '../types/index.ts';
import {
  INITIAL_COMPANIES,
  INITIAL_STORES,
  INITIAL_PRODUCTS,
  INITIAL_ORDERS,
  INITIAL_BANKING,
  INITIAL_TICKETS,
  INITIAL_STAFF,
  INITIAL_AUDIT_LOGS,
  INITIAL_USER_SUBSCRIPTION,
  INITIAL_INVOICES,
  INITIAL_COMMISSIONS,
  INITIAL_REFUNDS,
  SUBSCRIPTION_PLANS,
  INITIAL_CUSTOMERS,
  INITIAL_DISCOUNTS,
  INITIAL_SHIPPING_ZONES,
  INITIAL_STORE_PAGES,
  INITIAL_STORE_APPS,
  INITIAL_STORE_TEMPLATES,
  DEFAULT_STORE_SECTIONS
} from '../data/mockData.ts';

type ServerFormationRequest = {
  id: string;
  entity: string;
  state: string;
  company_name: string;
  status: string;
  payment_status: string;
  revision: number;
  created_at: string;
  updated_at: string;
};

type FormationSelectionInput = {
  attempt_id: string;
  entity: 'LLC';
  state: string;
  company_name: string;
  activity: string;
  package: 'starter' | 'complete' | 'premium';
  addons: string[];
};

type FormationSelectionResult = {
  id: string;
  status?: string;
  duplicate?: boolean;
  paymentConfirmed?: boolean;
  documentsCollected?: boolean;
};

interface AppContextType {
  language: Language;
  setLanguage: (lang: Language) => void;
  theme: 'dark' | 'light';
  toggleTheme: () => void;
  mode: AppMode;
  setMode: (mode: AppMode) => void;
  user: UserProfile;
  switchRole: (role: UserRole) => void;
  companies: CompanyFormation[];
  addCompany: (comp: Omit<CompanyFormation, 'id' | 'filingDate' | 'status' | 'documents'>) => void;
  submitFormationSelection: (details: FormationSelectionInput) => Promise<FormationSelectionResult>;
  serverRequests: ServerFormationRequest[];
  serverRequestsLoading: boolean;
  serverRequestsError: string | null;
  refreshServerRequests: () => Promise<void>;
  updateCompanyStatus: (id: string, status: CompanyFormation['status']) => void;
  // QABS Stores Multi-Tenant Core
  stores: StoreInstance[];
  activeStoreId: string;
  setActiveStoreId: (id: string) => void;
  addStore: (store: Omit<StoreInstance, 'id' | 'productsCount' | 'ordersCount' | 'totalRevenue' | 'createdAt'> & { id?: string }) => void;
  createServerStoreDraft: (store: Omit<StoreInstance, 'id' | 'productsCount' | 'ordersCount' | 'totalRevenue' | 'createdAt'>) => Promise<boolean>;
  updateStoreTheme: (id: string, theme: StoreInstance['theme'], customDomain?: string) => void;
  updateStoreDetails: (id: string, updates: Partial<StoreInstance>) => void;
  submitStoreForApproval: (storeId: string) => void;
  reviewStoreApproval: (
    storeId: string,
    decision: 'approved_published' | 'changes_requested' | 'rejected',
    feedback?: string
  ) => void;
  requestPaymentActivation: (storeId: string, gatewayType: StoreInstance['gatewayType']) => void;
  approveStorePayment: (storeId: string, approved: boolean) => void;
  requestDomainVerification: (storeId: string, customDomain: string) => void;
  verifyStoreDomain: (storeId: string) => void;
  saveStoreSnapshot: (storeId: string, label: string) => void;
  restoreStoreSnapshot: (storeId: string, snapshotId: string) => void;
  updateStoreSections: (storeId: string, sections: StoreSectionBlock[]) => void;
  // Isolated Store Commerce Entities
  products: StoreProduct[];
  addProduct: (product: Omit<StoreProduct, 'id' | 'salesCount' | 'storeId'> & { storeId?: string }) => void;
  updateProduct: (id: string, updates: Partial<StoreProduct>) => void;
  deleteProduct: (id: string) => void;
  orders: StoreOrder[];
  addOrder: (order: Omit<StoreOrder, 'id' | 'orderNumber' | 'date'>) => void;
  updateOrderStatus: (id: string, status: StoreOrder['status'], trackingNumber?: string) => void;
  customers: StoreCustomer[];
  addCustomer: (customer: Omit<StoreCustomer, 'id' | 'ordersCount' | 'totalSpent' | 'lastOrderDate'>) => void;
  discounts: StoreDiscount[];
  addDiscount: (discount: Omit<StoreDiscount, 'id' | 'usedCount'>) => void;
  toggleDiscountStatus: (id: string) => void;
  shippingZones: StoreShippingZone[];
  addShippingZone: (zone: Omit<StoreShippingZone, 'id'>) => void;
  storePages: StorePageItem[];
  saveStorePage: (page: Omit<StorePageItem, 'id' | 'updatedAt'> & { id?: string }) => void;
  deleteStorePage: (id: string) => void;
  storeApps: StoreAppAddon[];
  toggleStoreApp: (appId: string, storeId: string) => void;
  storeTemplates: StoreTemplatePreset[];
  addStoreTemplate: (tpl: Omit<StoreTemplatePreset, 'id'>) => void;
  triggerSystemBackup: (targetLabel?: string) => void;
  // Support, Staff, Audit & Subscriptions
  banking: BankingAccount[];
  addBankAccount: (bank: Omit<BankingAccount, 'id' | 'balance' | 'status'>) => void;
  tickets: SupportTicket[];
  addTicket: (t: Omit<SupportTicket, 'id' | 'ticketNumber' | 'createdAt' | 'updatedAt' | 'status'>) => void;
  resolveTicket: (id: string) => void;
  staff: StaffMember[];
  addStaff: (s: Omit<StaffMember, 'id' | 'lastActive' | 'status'>) => void;
  auditLogs: AuditLogItem[];
  subscription: UserSubscription;
  changeSubscriptionPlan: (planId: 'starter' | 'growth' | 'enterprise', cycle: 'monthly' | 'annual') => void;
  invoices: Invoice[];
  commissions: CommissionRecord[];
  refunds: RefundRecord[];
  issueRefund: (orderNumber: string, amount: number, reasonAr: string, reasonEn: string) => void;
  topUpCredits: (amount: number) => void;
  workspaceStorageBlocked: boolean;
  verifyLocalWorkspaceUnchanged: () => boolean;
  // Auth state & modals
  authModalOpen: boolean;
  setAuthModalOpen: (open: boolean) => void;
  authMode: 'login' | 'register' | 'recover';
  setAuthMode: (mode: 'login' | 'register' | 'recover') => void;
  login: (email: string, password: string) => Promise<void>;
  register: (name: string, email: string, companyName: string, password: string) => Promise<void>;
  requestPasswordReset: (email: string) => Promise<boolean>;
  resetPassword: (token: string, password: string) => Promise<boolean>;
  logout: () => Promise<void>;
  toastMessage: string | null;
  showToast: (msg: string) => void;
}

const safeStorageGet = (key: string): string | null => {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
};

const safeStorageSet = (key: string, value: string): void => {
  try {
    localStorage.setItem(key, value);
  } catch {
    // Storage may be disabled or full; the in-memory demo remains usable.
  }
};

const LOCAL_WORKSPACE_KEY = 'qabs_workspace_data_v1';

type LocalWorkspaceData = Record<string, unknown>;

const readLocalValue = <T,>(saved: LocalWorkspaceData, key: string, fallback: T): T => {
  if (saved.schemaVersion !== 1) return fallback;
  const value = saved[key];
  if (value === undefined || value === null) return fallback;
  if (Array.isArray(fallback)) return (Array.isArray(value) ? value : fallback) as T;
  if (typeof fallback === 'object') {
    return (typeof value === 'object' && !Array.isArray(value) ? value : fallback) as T;
  }
  return (typeof value === typeof fallback ? value : fallback) as T;
};

const AppContext = createContext<AppContextType | undefined>(undefined);

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [workspaceStorage] = useState(() => {
    try { return window.localStorage; } catch { return null; }
  });
  const [initialWorkspace] = useState(() => inspectLocalWorkspace(workspaceStorage, LOCAL_WORKSPACE_KEY));
  const persistenceRef = useRef(initialWorkspace);
  const serverStoreHydrationRef = useRef(0);
  const serverRequestHydrationRef = useRef(0);
  const [workspaceStorageBlocked, setWorkspaceStorageBlocked] = useState(!initialWorkspace.writable);
  const savedWorkspace: LocalWorkspaceData = initialWorkspace.data;

  const verifyLocalWorkspaceUnchanged = () => {
    const current = isLocalSnapshotCurrent(workspaceStorage, LOCAL_WORKSPACE_KEY, persistenceRef.current);
    if (!current) {
      persistenceRef.current = { ...persistenceRef.current, writable: false };
      setWorkspaceStorageBlocked(true);
    }
    return current;
  };
  const savedOrders = readLocalValue(savedWorkspace, 'orders', INITIAL_ORDERS).map(order => ({
    ...order,
    // No local demo action can confirm a real charge or refund.
    status: order.status === 'paid' || order.status === 'refunded' ? 'processing' as const : order.status
  }));
  const savedInvoices = readLocalValue(savedWorkspace, 'invoices', INITIAL_INVOICES).map(invoice => ({
    ...invoice,
    status: (invoice.status as string) === 'paid' ? 'pending' as const : invoice.status
  }));
  const savedRefunds = readLocalValue(savedWorkspace, 'refunds', INITIAL_REFUNDS).map(refund => ({
    ...refund,
    status: (refund.status as string) === 'processed' ? 'requested' as const : refund.status
  }));
  const savedCommissions = readLocalValue(savedWorkspace, 'commissions', INITIAL_COMMISSIONS).map(commission => ({
    ...commission,
    status: (commission.status as string) === 'settled' ? 'pending' as const : commission.status
  }));
  const savedSubscription = readLocalValue(savedWorkspace, 'subscription', INITIAL_USER_SUBSCRIPTION);
  const savedStores = readLocalValue(savedWorkspace, 'stores', INITIAL_STORES).map(store => ({
    ...store,
    // Local preview data must never claim that a real storefront, payment gateway or domain is live.
    status: store.status === 'active' ? 'draft' as const : store.status,
    approvalStatus: store.approvalStatus === 'approved_published' ? 'draft' as const : store.approvalStatus,
    paymentConnected: false,
    paymentApprovalStatus: store.paymentApprovalStatus === 'approved_active' ? 'unconfigured' as const : store.paymentApprovalStatus,
    domainVerified: false,
    domainStatus: store.domainStatus === 'verified_active' ? 'pending_verification' as const : store.domainStatus,
    totalRevenue: 0
  }));
  const [language, setLanguageState] = useState<Language>(() => {
    const storedLanguage = safeStorageGet('qabs_lang');
    return storedLanguage === 'en' || storedLanguage === 'ar' ? storedLanguage : 'ar';
  });

  const [theme, setTheme] = useState<'dark' | 'light'>(() => {
    return safeStorageGet('qabs_theme_v2') === 'dark' ? 'dark' : 'light';
  });

  const [mode, setMode] = useState<AppMode>(() => {
    const hash = window.location.hash;
    return hash.startsWith('#/workspace/') || hash === '#/overview' || hash === '#/home' ? 'portal' : 'landing';
  });
  const [user, setUser] = useState<UserProfile>({
    id: 'guest',
    name: 'زائر متاجر قبس',
    email: 'guest@qabs1.store',
    role: 'merchant',
    avatar: '',
    credits: 0
  });
  const [companies, setCompanies] = useState<CompanyFormation[]>(readLocalValue<CompanyFormation[]>(savedWorkspace, 'companies', INITIAL_COMPANIES).filter(company => !String(company.notes || '').includes('Demo sample record only')));
  const [stores, setStores] = useState<StoreInstance[]>(savedStores);
  const [activeStoreId, setActiveStoreId] = useState<string>(() => {
    const savedActiveId = savedWorkspace.activeStoreId;
    return typeof savedActiveId === 'string' && savedStores.some(store => store.id === savedActiveId)
      ? savedActiveId
      : savedStores[0]?.id || INITIAL_STORES[0]?.id || 'store_01';
  });
  const [products, setProducts] = useState<StoreProduct[]>(readLocalValue(savedWorkspace, 'products', INITIAL_PRODUCTS));
  const [orders, setOrders] = useState<StoreOrder[]>(savedOrders);
  const [customers, setCustomers] = useState<StoreCustomer[]>(readLocalValue(savedWorkspace, 'customers', INITIAL_CUSTOMERS));
  const [discounts, setDiscounts] = useState<StoreDiscount[]>(readLocalValue(savedWorkspace, 'discounts', INITIAL_DISCOUNTS));
  const [shippingZones, setShippingZones] = useState<StoreShippingZone[]>(readLocalValue(savedWorkspace, 'shippingZones', INITIAL_SHIPPING_ZONES));
  const [storePages, setStorePages] = useState<StorePageItem[]>(readLocalValue(savedWorkspace, 'storePages', INITIAL_STORE_PAGES));
  const [storeApps, setStoreApps] = useState<StoreAppAddon[]>(readLocalValue(savedWorkspace, 'storeApps', INITIAL_STORE_APPS));
  const [storeTemplates, setStoreTemplates] = useState<StoreTemplatePreset[]>(readLocalValue(savedWorkspace, 'storeTemplates', INITIAL_STORE_TEMPLATES));

  const [banking, setBanking] = useState<BankingAccount[]>(INITIAL_BANKING);
  const [tickets, setTickets] = useState<SupportTicket[]>(readLocalValue(savedWorkspace, 'tickets', INITIAL_TICKETS));
  const [staff, setStaff] = useState<StaffMember[]>(readLocalValue(savedWorkspace, 'staff', INITIAL_STAFF));
  const [auditLogs, setAuditLogs] = useState<AuditLogItem[]>(readLocalValue(savedWorkspace, 'auditLogs', INITIAL_AUDIT_LOGS));
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  // Subscription & Billing states
  const [subscription, setSubscription] = useState<UserSubscription>({ ...savedSubscription, status: (savedSubscription.status as string) === 'active' ? 'pending' : savedSubscription.status });
  const [invoices, setInvoices] = useState<Invoice[]>(savedInvoices);
  const [commissions] = useState<CommissionRecord[]>(savedCommissions);
  const [refunds, setRefunds] = useState<RefundRecord[]>(savedRefunds);

  // Auth modal states
  const [serverStoresLoading, setServerStoresLoading] = useState(false);
  const [serverRequests, setServerRequests] = useState<ServerFormationRequest[]>([]);
  const [serverRequestsLoading, setServerRequestsLoading] = useState(false);
  const [serverRequestsError, setServerRequestsError] = useState<string | null>(null);
  const [authModalOpen, setAuthModalOpen] = useState<boolean>(false);
  const [authMode, setAuthMode] = useState<'login' | 'register' | 'recover'>('login');

  useEffect(() => {
    document.documentElement.lang = language;
    document.documentElement.dir = language === 'ar' ? 'rtl' : 'ltr';
    safeStorageSet('qabs_lang', language);
  }, [language]);

  useEffect(() => {
    if (theme === 'dark') {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
    safeStorageSet('qabs_theme_v2', theme);
  }, [theme]);

  // Persist demo workspace records on this device only. No credentials or bank-account details are stored.
  useEffect(() => {
    const updated = writeLocalSnapshot(workspaceStorage, LOCAL_WORKSPACE_KEY, persistenceRef.current, {
        schemaVersion: 1,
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
      });
    persistenceRef.current = updated;
    if (!updated.writable) setWorkspaceStorageBlocked(true);
  }, [
    companies, stores, activeStoreId, products, orders, customers, discounts,
    shippingZones, storePages, storeApps, storeTemplates, tickets, staff,
    auditLogs, subscription, invoices, commissions, refunds
  ]);

  const setLanguage = (lang: Language) => {
    setLanguageState(lang);
  };

  const toggleTheme = () => {
    setTheme(prev => (prev === 'dark' ? 'light' : 'dark'));
  };

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => {
      setToastMessage(null);
    }, 3500);
  };

  const appendAudit = (actionAr: string, actionEn: string, target: string, status: AuditLogItem['status'] = 'success') => {
    setAuditLogs(prev => [
      {
        id: `log_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        timestamp: new Date().toISOString().replace('T', ' ').slice(0, 16),
        actor: user.name,
        actionAr,
        actionEn,
        target,
        status
      },
      ...prev
    ]);
  };

  // Client-side tenant guard for the local demo only; production requires server-side authorization.
  const canAccessStore = (storeId: string) => {
    const target = stores.find(store => store.id === storeId);
    if (!target) return false;
    if (user.role === 'super_admin' || user.role === 'admin') return true;
    const isOwner = target.ownerId === user.id || target.ownerEmail?.toLowerCase() === user.email.toLowerCase();
    const isAssignedStaff = staff.some(member => member.status === 'active' && member.storeId === storeId && member.email.toLowerCase() === user.email.toLowerCase());
    return isOwner || isAssignedStaff;
  };

  const switchRole = (_newRole: UserRole) => {
    showToast(language === 'ar'
      ? 'لا يمكن تبديل الصلاحيات من الواجهة؛ تُحدد الصلاحيات من الخادم.'
      : 'Roles cannot be switched in the UI; permissions are assigned by the server.');
  };

  const addCompany = (comp: Omit<CompanyFormation, 'id' | 'filingDate' | 'status' | 'documents'>) => {
    if (!comp.companyName?.trim() || comp.companyName.trim().length < 2) {
      showToast(language === 'ar' ? 'أدخل اسماً صحيحاً للشركة.' : 'Enter a valid company name.');
      return;
    }
    const newComp: CompanyFormation = {
      ...comp,
      id: `comp_${Date.now()}`,
      ownerId: user.id,
      filingDate: new Date().toISOString().split('T')[0],
      status: 'under_review',
      renewalDueDate: new Date(Date.now() + 365 * 24 * 60 * 60 * 1000).toISOString().split('T')[0],
      documents: []
    };
    setCompanies(prev => [newComp, ...prev]);
    showToast(language === 'ar'
      ? 'تم حفظ طلب التأسيس محلياً كمسودة تجريبية؛ لم يتم إرساله إلى أي جهة حكومية.'
      : 'Formation request saved locally as a demo draft; nothing was filed with a government agency.');
  };

  const submitFormationSelection = async (details: FormationSelectionInput): Promise<FormationSelectionResult> => {
    const result = await studioApi.submitFormationSelection(details) as FormationSelectionResult;
    const requestId = ++serverRequestHydrationRef.current;
    setServerRequestsLoading(true);
    try {
      const payload = await studioApi.listRequests();
      if (requestId === serverRequestHydrationRef.current) {
        setServerRequests(Array.isArray(payload?.requests) ? payload.requests as ServerFormationRequest[] : []);
        setServerRequestsError(null);
      }
    } catch {
      if (requestId === serverRequestHydrationRef.current) {
        setServerRequestsError('requests_unavailable');
      }
    } finally {
      if (requestId === serverRequestHydrationRef.current) setServerRequestsLoading(false);
    }
    return result;
  };

  const updateCompanyStatus = (id: string, status: CompanyFormation['status']) => {
    const target = companies.find(company => company.id === id);
    if (!target || (user.role !== 'super_admin' && target.ownerId !== user.id)) {
      showToast(language === 'ar' ? 'لا تملك الوصول إلى ملف الشركة هذا.' : 'You do not have access to this company record.');
      return;
    }
    if (status === 'approved' || status === 'submitted_to_state') {
      showToast(language === 'ar'
        ? 'لا يمكن تسجيل اعتماد حكومي أو إيداع فعلي في الوضع التجريبي.'
        : 'Government approval and state filing cannot be recorded in local demo mode.');
      return;
    }
    setCompanies(prev => prev.map(c => (c.id === id ? { ...c, status } : c)));
  };

  // --- QABS STORES MULTI-TENANT ACTIONS ---
  const addStore = (
    storeData: Omit<StoreInstance, 'id' | 'productsCount' | 'ordersCount' | 'totalRevenue' | 'createdAt'> & { id?: string }
  ) => {
    const cleanName = storeData.name.trim();
    const cleanSubdomain = storeData.subdomain.trim().toLowerCase();
    const slug = cleanSubdomain.replace(/\.qabs1\.store$/, '');
    if (cleanName.length < 2 || !/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(slug)) {
      showToast(language === 'ar' ? 'اسم المتجر أو الرابط الفرعي غير صالح.' : 'Store name or subdomain is invalid.');
      return;
    }
    if (stores.some(store => store.subdomain.toLowerCase() === `${slug}.qabs1.store`)) {
      showToast(language === 'ar' ? 'الرابط الفرعي مستخدم بالفعل.' : 'That subdomain is already in use.');
      return;
    }
    const newStoreId = storeData.id || `store_${Date.now()}`;
    const today = new Date().toISOString().split('T')[0];
    const newStore: StoreInstance = {
      ...storeData,
      name: cleanName,
      subdomain: `${slug}.qabs1.store`,
      id: newStoreId,
      ownerId: user.role === 'super_admin' ? (storeData.ownerId || user.id) : user.id,
      ownerName: user.role === 'super_admin' ? (storeData.ownerName || user.name) : user.name,
      ownerEmail: user.role === 'super_admin' ? (storeData.ownerEmail || user.email) : user.email,
      activityAr: storeData.activityAr || 'تجارة إلكترونية عامة',
      activityEn: storeData.activityEn || 'General Commerce',
      country: storeData.country || 'SA',
      defaultLanguage: storeData.defaultLanguage || 'both',
      taxRate: storeData.taxRate ?? 15,
      productsCount: 0,
      ordersCount: 0,
      totalRevenue: 0,
      createdAt: today,
      status: 'draft',
      approvalStatus: 'draft',
      paymentConnected: false,
      paymentApprovalStatus: 'unconfigured',
      domainVerified: false,
      templateId: storeData.templateId || 'tpl_luxury_gold',
      primaryColor: storeData.primaryColor || '#004457',
      accentColor: storeData.accentColor || '#C8A24A',
      fontFamily: storeData.fontFamily || 'Cairo',
      headerStyle: storeData.headerStyle || 'executive',
      footerTextAr: storeData.footerTextAr || `جميع الحقوق محفوظة © ${storeData.name} — يعمل عبر منصة متاجر قبس QABS Stores`,
      footerTextEn: storeData.footerTextEn || `All rights reserved © ${storeData.name} — Powered by QABS Stores`,
      sections: storeData.sections || DEFAULT_STORE_SECTIONS.map(sec => ({ ...sec })),
      designVersions: [
        {
          id: `ver_${Date.now()}`,
          label: 'النسخة التأسيسية 1.0',
          savedAt: new Date().toISOString().replace('T', ' ').slice(0, 16),
          theme: storeData.theme || 'gold_executive',
          primaryColor: storeData.primaryColor || '#004457',
          accentColor: storeData.accentColor || '#C8A24A',
          fontFamily: storeData.fontFamily || 'Cairo',
          sections: (storeData.sections || DEFAULT_STORE_SECTIONS).map(s => ({ ...s }))
        }
      ]
    };

    setStores(prev => [newStore, ...prev]);
    setActiveStoreId(newStore.id);

    // Seed default isolated pages for the new store
    const defaultPages: StorePageItem[] = [
      {
        id: `pg_${Date.now()}_1`,
        storeId: newStoreId,
        slug: 'home',
        titleAr: 'الصفحة الرئيسية',
        titleEn: 'Home Page',
        type: 'home',
        contentAr: `مرحباً بكم في ${storeData.name} — وجهتكم الأولى للتسوق الإلكتروني الموثوق.`,
        contentEn: `Welcome to ${storeData.name} — your premier online shopping destination.`,
        published: false,
        updatedAt: today
      },
      {
        id: `pg_${Date.now()}_2`,
        storeId: newStoreId,
        slug: 'about',
        titleAr: 'من نحن',
        titleEn: 'About Us',
        type: 'about',
        contentAr: `نحن في ${storeData.name} نلتزم بتقديم منتجات عالية الجودة وخدمة عملاء استثنائية.`,
        contentEn: `At ${storeData.name}, we are committed to top-tier quality and customer care.`,
        published: false,
        updatedAt: today
      },
      {
        id: `pg_${Date.now()}_3`,
        storeId: newStoreId,
        slug: 'contact',
        titleAr: 'اتصل بنا',
        titleEn: 'Contact Us',
        type: 'contact',
        contentAr: `للتواصل مع فريق خدمة العملاء في ${storeData.name}: البريد الإلكتروني ${user.email}`,
        contentEn: `Contact ${storeData.name} support via email: ${user.email}`,
        published: true,
        updatedAt: today
      },
      {
        id: `pg_${Date.now()}_4`,
        storeId: newStoreId,
        slug: 'policy',
        titleAr: 'سياسة الاستبدال والاسترجاع',
        titleEn: 'Return & Refund Policy',
        type: 'policy',
        contentAr: 'يحق للعميل طلب الاستبدال أو الاسترجاع خلال 14 يوماً من تاريخ استلام الطلب.',
        contentEn: 'Customers may request a return or exchange within 14 days of delivery.',
        published: true,
        updatedAt: today
      }
    ];
    setStorePages(prev => [...defaultPages, ...prev]);

    appendAudit(
      `إنشاء متجر إلكتروني مستقل جديد (${storeData.name}) بانتظار التجهيز والاعتماد`,
      `Created new isolated store (${storeData.name}) in draft state`,
      `${storeData.subdomain}`
    );

    showToast(
      language === 'ar'
        ? `تم إنشاء متجر "${storeData.name}" بنجاح! يمكنك الآن تخصيصه وإضافة منتجاته.`
        : `Store "${storeData.name}" created! Customize and add products now.`
    );
  };

  const createServerStoreDraft = async (
    storeData: Omit<StoreInstance, 'id' | 'productsCount' | 'ordersCount' | 'totalRevenue' | 'createdAt'>
  ): Promise<boolean> => {
    if (serverStoresLoading) {
      showToast(language === 'ar' ? 'جارٍ تحميل متاجرك المحفوظة، حاول بعد لحظة.' : 'Your saved stores are still loading. Try again in a moment.');
      return false;
    }
    if (!user.id || user.id === 'guest') {
      showToast(language === 'ar' ? 'سجّل الدخول أولاً لإنشاء متجر محفوظ.' : 'Sign in before creating a saved store.');
      return false;
    }
    const cleanName = storeData.name.trim();
    const cleanSubdomain = storeData.subdomain.trim().toLowerCase();
    const slug = cleanSubdomain.replace(/\.qabs1\.store$/, '');
    if (cleanName.length < 2 || !/^[a-z0-9](?:[a-z0-9-]{0,53}[a-z0-9])?$/.test(slug)) {
      showToast(language === 'ar' ? 'اسم المتجر أو الرابط الفرعي غير صالح.' : 'Store name or subdomain is invalid.');
      return false;
    }
    if (stores.some(store => store.subdomain.toLowerCase() === `${slug}.qabs1.store`)) {
      showToast(language === 'ar' ? 'الرابط الفرعي مستخدم بالفعل.' : 'That subdomain is already in use.');
      return false;
    }
    try {
      const templateKeyByUi: Record<string, string> = {
        tpl_luxury_royal: 'qabs-furniture',
        tpl_aqua_modern: 'classic-store',
        tpl_minimal_fashion: 'qabs-fashion',
        tpl_tech_dark: 'digital-store',
        tpl_specialty_cafe: 'booking-store'
      };
      const uiTemplateId = String(storeData.templateId || 'tpl_aqua_modern');
      const templateKey = templateKeyByUi[uiTemplateId] || 'classic-store';
      const response = await studioApi.createStoreDraft({ name: cleanName, templateKey });
      const serverStore = response?.store || response?.data?.store;
      const serverId = response?.id || serverStore?.id || response?.data?.id;
      if (typeof serverId !== 'string' || !serverId) {
        throw new Error('server_store_id_missing');
      }

      // Persist the requested subdomain as draft metadata in the server-owned content record.
      // It remains a proposal only; domain reservation and publication are separate operations.
      let draftSlug = createDraftSlug(cleanName, serverId);
      try {
        const initialContent = await studioApi.getStoreContent(serverId);
        if (!initialContent?.config || !Number.isSafeInteger(initialContent.revision)) {
          throw new Error('store_content_initialization_failed');
        }
        const savedContent = await studioApi.saveStoreContent(serverId, {
          revision: initialContent.revision,
          config: { ...initialContent.config, slug, templateId: uiTemplateId }
        });
        if (savedContent?.config?.slug !== slug) throw new Error('store_subdomain_not_persisted');
        draftSlug = slug;
      } catch (contentError) {
        const warning = contentError instanceof Error ? contentError.message : 'store_subdomain_not_persisted';
        showToast(language === 'ar'
          ? `تم إنشاء المسودة، لكن تعذّر حفظ الرابط المقترح؛ سيظهر رابط مؤقت حتى إعادة المحاولة: ${warning}`
          : `Draft created, but the proposed subdomain was not saved; a temporary placeholder is shown: ${warning}`);
      }

      addStore({
        ...storeData,
        name: cleanName,
        subdomain: draftSlug + '.qabs1.store',
        id: serverId
      });
      return true;
    } catch (error) {
      const message = error instanceof Error ? error.message : 'store_creation_failed';
      showToast(language === 'ar' ? `تعذر حفظ المتجر على الخادم: ${message}` : `Could not save store on server: ${message}`);
      return false;
    }
  };

  const updateStoreTheme = (id: string, newTheme: StoreInstance['theme'], customDomain?: string) => {
    if (!canAccessStore(id)) return;
    setStores(prev =>
      prev.map(s => (s.id === id ? { ...s, theme: newTheme, customDomain: customDomain ?? s.customDomain } : s))
    );
    showToast(language === 'ar' ? 'تم تحديث مظهر المتجر بنجاح' : 'Store theme updated successfully');
  };

  const updateStoreDetails = (id: string, updates: Partial<StoreInstance>) => {
    if (!canAccessStore(id)) {
      showToast(language === 'ar' ? 'المتجر غير موجود أو لا تملك الوصول إليه.' : 'Store not found or access denied.');
      return;
    }
    if (updates.name !== undefined && updates.name.trim().length < 2) {
      showToast(language === 'ar' ? 'اسم المتجر يجب أن يتكون من حرفين على الأقل.' : 'Store name must contain at least two characters.');
      return;
    }
    if (updates.taxRate !== undefined && (!Number.isFinite(updates.taxRate) || updates.taxRate < 0 || updates.taxRate > 100)) {
      showToast(language === 'ar' ? 'نسبة الضريبة يجب أن تكون بين 0 و100.' : 'Tax rate must be between 0 and 100.');
      return;
    }
    // Keep identity, ownership, approval, payment and financial state outside editable profile fields.
    const {
      id: _id, ownerId: _ownerId, ownerName: _ownerName, ownerEmail: _ownerEmail,
      approvalStatus: _approvalStatus, status: _status, paymentConnected: _paymentConnected,
      paymentApprovalStatus: _paymentApprovalStatus, totalRevenue: _totalRevenue,
      productsCount: _productsCount, ordersCount: _ordersCount, ...safeUpdates
    } = updates;
    if (safeUpdates.name !== undefined) safeUpdates.name = safeUpdates.name.trim();
    setStores(prev => prev.map(store => (store.id === id ? { ...store, ...safeUpdates } : store)));
    showToast(language === 'ar' ? 'تم حفظ إعدادات وتصميم المتجر محلياً' : 'Store settings & design saved locally');
  };

  const submitStoreForApproval = async (storeId: string): Promise<void> => {
    const targetStore = stores.find(s => s.id === storeId);
    if (!canAccessStore(storeId)) {
      showToast(language === 'ar' ? 'لا تملك الوصول إلى هذا المتجر.' : 'You do not have access to this store.');
      return;
    }
    if (!targetStore) {
      showToast(language === 'ar' ? 'المتجر المحدد غير موجود.' : 'Selected store was not found.');
      return;
    }
    if (!targetStore.name.trim()) {
      showToast(language === 'ar' ? 'أدخل اسم المتجر أولاً.' : 'Enter a valid store name first.');
      return;
    }
    try {
      // The Worker validates ownership and the current lifecycle state before submission.
      await studioApi.submitStoreDraft(storeId);
      setStores(prev =>
        prev.map(s =>
          s.id === storeId
            ? {
                ...s,
                status: 'pending_approval',
                approvalStatus: 'pending_review',
                adminFeedback: undefined
              }
            : s
        )
      );
      appendAudit(
        `تم إرسال المتجر (${targetStore.name}) إلى إدارة قبس للمراجعة`,
        `Store (${targetStore.name}) submitted to QABS for review`,
        targetStore.subdomain || storeId,
        'info'
      );
      showToast(
        language === 'ar'
          ? 'تم إرسال مسودة المتجر إلى الخادم بنجاح، وهي بانتظار المراجعة.'
          : 'Store draft was submitted to the server and is awaiting review.'
      );
    } catch (error) {
      const message = error instanceof Error ? error.message : 'store_submission_failed';
      showToast(
        language === 'ar'
          ? `تعذر إرسال المتجر للمراجعة: ${message}`
          : `Could not submit the store for review: ${message}`
      );
    }
  };

  const reviewStoreApproval = async (
    storeId: string,
    decision: 'approved_published' | 'changes_requested' | 'rejected',
    feedback?: string
  ) => {
    if (user.role !== 'admin' && user.role !== 'super_admin') {
      showToast(language === 'ar' ? 'هذه العملية متاحة لمسؤول النظام فقط.' : 'Only an authorized admin can review store drafts.');
      return;
    }
    const targetStore = stores.find(s => s.id === storeId);
    if (!targetStore || targetStore.approvalStatus !== 'pending_review') {
      showToast(language === 'ar' ? 'لا يوجد طلب مراجعة صالح لهذا المتجر.' : 'No valid pending review exists for this store.');
      return;
    }

    const action = decision === 'approved_published'
      ? 'approve'
      : decision === 'changes_requested'
      ? 'request_changes'
      : 'reject';
    let serverResult;
    try {
      serverResult = await studioApi.reviewStoreDraft(storeId, {
        action,
        note: feedback || ''
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'store_review_failed';
      showToast(language === 'ar' ? `تعذرت مراجعة المتجر: ${message}` : `Store review failed: ${message}`);
      return;
    }

    const approvalStatus = serverResult?.status === 'approved'
      ? 'approved'
      : serverResult?.status === 'changes_requested'
      ? 'changes_requested'
      : 'rejected';
    setStores(prev =>
      prev.map(s =>
        s.id === storeId
          ? {
              ...s,
              approvalStatus,
              // Approval is not publication; publishing remains a separate disabled operation.
              status: approvalStatus === 'rejected' ? 'suspended' : 'draft',
              adminFeedback: serverResult?.review_note || feedback || ''
            }
          : s
      )
    );

    const statusLabelAr =
      approvalStatus === 'approved'
        ? 'اعتماد المسودة دون نشر'
        : approvalStatus === 'changes_requested'
        ? 'طلب تعديلات على المسودة'
        : 'رفض المسودة';

    appendAudit(
      `${statusLabelAr}: ${targetStore.name || storeId}`,
      `Store review decision (${approvalStatus}): ${targetStore.name || storeId}`,
      targetStore.subdomain || storeId,
      approvalStatus === 'approved' ? 'info' : 'warning'
    );

    showToast(
      language === 'ar'
        ? `تم حفظ قرار المراجعة: ${statusLabelAr}`
        : `Store review decision saved: ${approvalStatus}. Publication remains disabled.`
    );
  };

  const requestPaymentActivation = (storeId: string, gatewayType: StoreInstance['gatewayType']) => {
    if (!canAccessStore(storeId)) return;
    const targetStore = stores.find(s => s.id === storeId);
    setStores(prev =>
      prev.map(s =>
        s.id === storeId
          ? {
              ...s,
              gatewayType,
              paymentConnected: false,
              paymentApprovalStatus: 'pending_admin_approval'
            }
          : s
      )
    );
    appendAudit(
      `طلب تفعيل بوابة الدفع (${gatewayType}) للمتجر ${targetStore?.name} — بانتظار التحقق اليدوي من قبس`,
      `Requested payment gateway (${gatewayType}) activation for ${targetStore?.name} — pending manual admin verification`,
      targetStore?.subdomain || storeId,
      'info'
    );
    showToast(
      language === 'ar'
        ? `تم حفظ طلب ربط بوابة ${gatewayType} محلياً؛ لم يتم إرساله إلى إدارة قبس.`
        : `Payment gateway ${gatewayType} request saved locally; nothing was sent to QABS Admin.`
    );
  };

  const approveStorePayment = (storeId: string, approved: boolean) => {
    if (user.role !== 'super_admin' || !canAccessStore(storeId)) {
      showToast(language === 'ar' ? 'هذه العملية متاحة لمعاينة الإدارة العليا فقط.' : 'This demo action is limited to the super-admin preview.');
      return;
    }
    const targetStore = stores.find(s => s.id === storeId);
    if (!targetStore || targetStore.paymentApprovalStatus !== 'pending_admin_approval') {
      showToast(language === 'ar' ? 'لا يوجد طلب دفع معلّق لهذا المتجر.' : 'No pending payment request exists for this store.');
      return;
    }
    // A local demo cannot verify provider credentials or activate a real payment gateway.
    setStores(prev =>
      prev.map(s =>
        s.id === storeId
          ? {
              ...s,
              paymentConnected: false,
              paymentApprovalStatus: approved ? 'demo_approved_not_connected' : 'unconfigured'
            }
          : s
      )
    );
    appendAudit(
      approved
        ? `تسجيل موافقة تجريبية على طلب بوابة الدفع (${targetStore?.gatewayType}) دون تفعيل فعلي للمتجر ${targetStore?.name}`
        : `إيقاف/رفض تفعيل بوابة الدفع للمتجر ${targetStore?.name}`,
      approved
        ? `Demo approval recorded for ${targetStore?.gatewayType}; real gateway remains disconnected for ${targetStore?.name}`
        : `Rejected payment gateway for ${targetStore?.name}`,
      targetStore?.subdomain || storeId,
      approved ? 'info' : 'warning'
    );
    showToast(
      language === 'ar'
        ? approved
          ? 'تم تسجيل الموافقة التجريبية فقط؛ بوابة الدفع غير مفعّلة فعلياً.'
          : 'تم رفض طلب بوابة الدفع'
        : approved
        ? 'Demo approval recorded only; no real payment gateway was activated.'
        : 'Payment gateway request rejected'
    );
  };

  const requestDomainVerification = (storeId: string, customDomain: string) => {
    if (!canAccessStore(storeId)) return;
    const cleanDomain = customDomain.trim().toLowerCase().replace(/^https?:\/\//, '').replace(/\/$/, '');
    const validDomain = /^(?=.{1,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/.test(cleanDomain);
    if (!stores.some(store => store.id === storeId) || !validDomain) {
      showToast(language === 'ar' ? 'أدخل نطاقاً صحيحاً مثل shop.example.com.' : 'Enter a valid domain such as shop.example.com.');
      return;
    }
    setStores(prev =>
      prev.map(s =>
        s.id === storeId
          ? {
              ...s,
              customDomain: cleanDomain,
              domainVerified: false
            }
          : s
      )
    );
    appendAudit(
      `طلب ربط نطاق مخصص (${cleanDomain}) بانتظار فحص DNS من قبس`,
      `Saved custom domain request (${cleanDomain}) locally; DNS was not checked`,
      cleanDomain,
      'info'
    );
    showToast(
      language === 'ar'
        ? `تم حفظ النطاق ${cleanDomain} محلياً؛ لم يتم إرسال طلب أو فحص DNS`
        : `Domain ${cleanDomain} saved locally; no request was sent and DNS was not checked`
    );
  };

  const verifyStoreDomain = (storeId: string) => {
    const targetStore = stores.find(s => s.id === storeId);
    // DNS and certificate provisioning require an external provider; never simulate success locally.
    appendAudit(
      `تعذر التحقق الفعلي من DNS للنطاق ${targetStore?.customDomain} في الوضع المحلي`,
      `DNS verification was not performed for ${targetStore?.customDomain}; local demo only`,
      targetStore?.customDomain || storeId,
      'warning'
    );
    showToast(
      language === 'ar'
        ? 'لم يتم التحقق من DNS أو تفعيل SSL؛ يلزم فحص فعلي لدى مزود النطاق.'
        : 'DNS was not verified and SSL was not provisioned; provider-side verification is required.'
    );
  };

  const saveStoreSnapshot = (storeId: string, label: string) => {
    if (!canAccessStore(storeId)) return;
    setStores(prev =>
      prev.map(s => {
        if (s.id !== storeId) return s;
        const newSnap = {
          id: `ver_${Date.now()}`,
          label: label || `نسخة محفوظة (${new Date().toLocaleTimeString()})`,
          savedAt: new Date().toISOString().replace('T', ' ').slice(0, 16),
          theme: s.theme,
          primaryColor: s.primaryColor || '#004457',
          accentColor: s.accentColor || '#C8A24A',
          fontFamily: s.fontFamily || 'Cairo',
          sections: (s.sections || DEFAULT_STORE_SECTIONS).map(sec => ({ ...sec }))
        };
        return {
          ...s,
          designVersions: [newSnap, ...(s.designVersions || [])]
        };
      })
    );
    showToast(
      language === 'ar'
        ? 'تم حفظ نسخة التصميم في سجل استوديو قبس بنجاح'
        : 'Saved design snapshot in QABS Studio history'
    );
  };

  const restoreStoreSnapshot = (storeId: string, snapshotId: string) => {
    if (!canAccessStore(storeId)) return;
    setStores(prev =>
      prev.map(s => {
        if (s.id !== storeId) return s;
        const snap = (s.designVersions || []).find(v => v.id === snapshotId);
        if (!snap) return s;
        return {
          ...s,
          theme: snap.theme,
          primaryColor: snap.primaryColor,
          accentColor: snap.accentColor,
          fontFamily: snap.fontFamily,
          sections: snap.sections.map(sec => ({ ...sec }))
        };
      })
    );
    showToast(
      language === 'ar' ? 'تم استعادة نسخة التصميم بنجاح!' : 'Design version restored successfully!'
    );
  };

  const updateStoreSections = (storeId: string, sections: StoreSectionBlock[]) => {
    if (!canAccessStore(storeId)) return;
    setStores(prev => prev.map(s => (s.id === storeId ? { ...s, sections } : s)));
  };

  // --- PRODUCTS (Strictly isolated by storeId) ---
  const addProduct = (p: Omit<StoreProduct, 'id' | 'salesCount' | 'storeId'> & { storeId?: string }) => {
    const targetStoreId = p.storeId || activeStoreId;
    const price = Number(p.price);
    const stock = Number(p.stock);
    const cost = Number(p.costPrice ?? p.cost ?? 0);
    if (!canAccessStore(targetStoreId)) {
      showToast(language === 'ar' ? 'تعذر إضافة المنتج: المتجر غير موجود.' : 'Cannot add product: store not found.');
      return;
    }
    if (!Number.isFinite(price) || price < 0 || !Number.isFinite(stock) || stock < 0 ||
        !Number.isFinite(cost) || cost < 0 || !p.sku.trim()) {
      showToast(language === 'ar' ? 'تحقق من السعر والتكلفة والمخزون ورمز SKU.' : 'Check price, cost, stock and SKU values.');
      return;
    }
    if (products.some(item => item.storeId === targetStoreId && item.sku.trim().toLowerCase() === p.sku.trim().toLowerCase())) {
      showToast(language === 'ar' ? 'رمز SKU مستخدم بالفعل في هذا المتجر.' : 'This SKU is already used in this store.');
      return;
    }
    const newProduct: StoreProduct = {
      ...p,
      storeId: targetStoreId,
      id: `prod_${Date.now()}`,
      salesCount: 0
    };
    setProducts(prev => [newProduct, ...prev]);
    setStores(prev =>
      prev.map(s => (s.id === targetStoreId ? { ...s, productsCount: s.productsCount + 1 } : s))
    );
    showToast(language === 'ar' ? 'تم إضافة المنتج إلى المتجر بنجاح' : 'Product added to store catalog');
  };

  const updateProduct = (id: string, updates: Partial<StoreProduct>) => {
    const existing = products.find(p => p.id === id);
    if (!existing || !canAccessStore(existing.storeId)) {
      showToast(language === 'ar' ? 'المنتج غير موجود أو لا تملك الوصول إليه.' : 'Product not found.');
      return;
    }
    if (updates.storeId !== undefined && updates.storeId !== existing.storeId) {
      showToast(language === 'ar' ? 'لا يمكن نقل المنتج بين المتاجر من هذا النموذج.' : 'Products cannot be reassigned to another store here.');
      return;
    }
    const nextPrice = updates.price ?? existing.price;
    const nextStock = updates.stock ?? existing.stock;
    const nextCost = updates.costPrice ?? updates.cost ?? existing.costPrice ?? existing.cost ?? 0;
    if (!Number.isFinite(nextPrice) || nextPrice < 0 || !Number.isFinite(nextStock) || nextStock < 0 ||
        !Number.isFinite(nextCost) || nextCost < 0) {
      showToast(language === 'ar' ? 'القيم الرقمية يجب أن تكون أرقاماً موجبة أو صفراً.' : 'Numeric values must be zero or positive.');
      return;
    }
    const nextSku = (updates.sku ?? existing.sku).trim();
    if (!nextSku || products.some(p => p.id !== id && p.storeId === existing.storeId && p.sku.toLowerCase() === nextSku.toLowerCase())) {
      showToast(language === 'ar' ? 'رمز SKU فارغ أو مستخدم في المتجر.' : 'SKU is empty or already used in this store.');
      return;
    }
    setProducts(prev => prev.map(p => (p.id === id ? { ...p, ...updates, id: p.id, storeId: p.storeId, sku: nextSku } : p)));
    showToast(language === 'ar' ? 'تم تعديل بيانات المنتج والمخزون' : 'Product & inventory updated');
  };

  const deleteProduct = (id: string) => {
    const prod = products.find(p => p.id === id);
    if (!prod || !canAccessStore(prod.storeId)) {
      showToast(language === 'ar' ? 'المنتج غير موجود أو لا تملك الوصول إليه.' : 'Product not found or access denied.');
      return;
    }
    setProducts(prev => prev.filter(p => p.id !== id));
    if (prod) {
      setStores(prev =>
        prev.map(s => (s.id === prod.storeId ? { ...s, productsCount: Math.max(0, s.productsCount - 1) } : s))
      );
    }
    showToast(language === 'ar' ? 'تم حذف المنتج من المتجر' : 'Product deleted from store');
  };

  // --- ORDERS ---
  const addOrder = (orderData: Omit<StoreOrder, 'id' | 'orderNumber' | 'date'>) => {
    if (!canAccessStore(orderData.storeId) || orderData.status === 'paid' || !Number.isFinite(orderData.total) || orderData.total < 0 ||
        !Number.isInteger(orderData.itemsCount) || orderData.itemsCount < 1 ||
        (orderData.taxAmount !== undefined && (!Number.isFinite(orderData.taxAmount) || orderData.taxAmount < 0)) ||
        (orderData.shippingAmount !== undefined && (!Number.isFinite(orderData.shippingAmount) || orderData.shippingAmount < 0)) ||
        (orderData.shippingCost !== undefined && (!Number.isFinite(orderData.shippingCost) || orderData.shippingCost < 0))) {
      showToast(language === 'ar' ? 'بيانات الطلب غير صالحة أو المتجر غير موجود.' : 'Invalid order data or store not found.');
      return;
    }
    const newOrder: StoreOrder = {
      ...orderData,
      id: `ord_${Date.now()}`,
      orderNumber: `QBS-${Math.floor(10000 + Math.random() * 90000)}`,
      date: new Date().toISOString().split('T')[0]
    };
    setOrders(prev => [newOrder, ...prev]);
    setStores(prev =>
      prev.map(s =>
        s.id === orderData.storeId
          ? {
              ...s,
              ordersCount: s.ordersCount + 1,
              totalRevenue: s.totalRevenue + (orderData.status === 'paid' ? orderData.total : 0)
            }
          : s
      )
    );
    showToast(
      language === 'ar'
        ? `تم تسجيل الطلب التجريبي ${newOrder.orderNumber} محلياً؛ لم يتم تحصيل أي مبلغ.`
        : `Demo order ${newOrder.orderNumber} recorded locally; no payment was collected.`
    );
  };

  const updateOrderStatus = (id: string, status: StoreOrder['status'], trackingNumber?: string) => {
    const existing = orders.find(order => order.id === id);
    if (!existing || !canAccessStore(existing.storeId)) {
      showToast(language === 'ar' ? 'الطلب غير موجود أو لا تملك الوصول إليه.' : 'Order not found.');
      return;
    }
    if (status === 'refunded') {
      showToast(language === 'ar'
        ? 'سجل طلب استرداد منفصلاً؛ تغيير الحالة لا ينفذ تحويل أموال.'
        : 'Create a refund request separately; changing status does not move money.');
      return;
    }
    if (status === 'paid') {
      showToast(language === 'ar'
        ? 'لا يمكن تأكيد الدفع في الوضع المحلي؛ استخدم حالة قيد المعالجة حتى يتم الربط والتحقق.'
        : 'Payment cannot be confirmed in local demo mode; keep the order processing until a live provider verifies it.');
      return;
    }
    setOrders(prev =>
      prev.map(order =>
        order.id === id
          ? {
              ...order,
              status,
              trackingNumber: trackingNumber !== undefined ? trackingNumber : order.trackingNumber
            }
          : order
      )
    );
    showToast(language === 'ar' ? 'تم تحديث حالة الطلب محلياً' : 'Order status updated locally');
  };

  // --- CUSTOMERS ---
  const addCustomer = (c: Omit<StoreCustomer, 'id' | 'ordersCount' | 'totalSpent' | 'lastOrderDate'>) => {
    const normalizedEmail = c.email.trim().toLowerCase();
    if (!canAccessStore(c.storeId) || !c.name.trim() ||
        !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
      showToast(language === 'ar' ? 'أدخل اسماً وبريداً إلكترونياً صحيحاً واختر متجراً صالحاً.' : 'Enter a name, valid email and existing store.');
      return;
    }
    if (customers.some(customer => customer.storeId === c.storeId && customer.email.toLowerCase() === normalizedEmail)) {
      showToast(language === 'ar' ? 'هذا العميل مسجل بالفعل في المتجر.' : 'This customer already exists in this store.');
      return;
    }
    const newCustomer: StoreCustomer = {
      ...c,
      email: normalizedEmail,
      id: `cust_${Date.now()}`,
      ordersCount: 0,
      totalSpent: 0,
      lastOrderDate: new Date().toISOString().split('T')[0]
    };
    setCustomers(prev => [newCustomer, ...prev]);
    showToast(language === 'ar' ? 'تم إضافة العميل إلى قاعدة بيانات المتجر' : 'Customer added to store CRM');
  };

  // --- DISCOUNTS ---
  const addDiscount = (d: Omit<StoreDiscount, 'id' | 'usedCount'>) => {
    const code = d.code.trim().toUpperCase();
    if (!canAccessStore(d.storeId) || !/^[A-Z0-9_-]{3,32}$/.test(code) ||
        !Number.isFinite(d.value) || d.value <= 0 ||
        (d.type === 'percentage' && d.value > 100) ||
        !Number.isFinite(d.minOrderAmount) || d.minOrderAmount < 0 ||
        (d.maxUses !== undefined && (!Number.isInteger(d.maxUses) || d.maxUses < 1))) {
      showToast(language === 'ar' ? 'بيانات الخصم غير صالحة؛ تحقق من الرمز والقيمة والحدود.' : 'Invalid discount code, value or limits.');
      return;
    }
    if (discounts.some(item => item.storeId === d.storeId && item.code.toUpperCase() === code)) {
      showToast(language === 'ar' ? 'رمز الخصم موجود بالفعل في هذا المتجر.' : 'Discount code already exists in this store.');
      return;
    }
    const newDiscount: StoreDiscount = {
      ...d,
      code,
      id: `dsc_${Date.now()}`,
      usedCount: 0
    };
    setDiscounts(prev => [newDiscount, ...prev]);
    showToast(language === 'ar' ? `تم إنشاء كود الخصم ${d.code} بنجاح` : `Discount code ${d.code} created`);
  };

  const toggleDiscountStatus = (id: string) => {
    const target = discounts.find(discount => discount.id === id);
    if (!target || !canAccessStore(target.storeId)) return;
    setDiscounts(prev =>
      prev.map(d => (d.id === id ? { ...d, status: d.status === 'active' ? 'expired' : 'active' } : d))
    );
    showToast(language === 'ar' ? 'تم تحديث حالة الكوبون' : 'Coupon status updated');
  };

  // --- SHIPPING ZONES ---
  const addShippingZone = (z: Omit<StoreShippingZone, 'id'>) => {
    if (!canAccessStore(z.storeId) || !z.regionNameAr.trim() || !z.carrier.trim() ||
        !Number.isFinite(z.rate) || z.rate < 0) {
      showToast(language === 'ar' ? 'تحقق من المنطقة وشركة الشحن والتكلفة.' : 'Check shipping region, carrier and rate.');
      return;
    }
    const newZone: StoreShippingZone = {
      ...z,
      id: `shp_${Date.now()}`
    };
    setShippingZones(prev => [newZone, ...prev]);
    showToast(language === 'ar' ? 'تم إضافة منطقة وطريقة الشحن للمتجر' : 'Shipping zone added to store');
  };

  // --- STORE PAGES ---
  const saveStorePage = (page: Omit<StorePageItem, 'id' | 'updatedAt'> & { id?: string }) => {
    const today = new Date().toISOString().split('T')[0];
    const normalizedSlug = page.slug.trim().toLowerCase().replace(/[^a-z0-9-]/g, '-').replace(/-+/g, '-').replace(/^-|-$/g, '');
    if (!canAccessStore(page.storeId) || !normalizedSlug || !page.titleAr.trim()) {
      showToast(language === 'ar' ? 'تحقق من عنوان الصفحة والرابط والمتجر.' : 'Check page title, URL slug and store.');
      return;
    }
    if (storePages.some(existing => existing.storeId === page.storeId && existing.slug === normalizedSlug && existing.id !== page.id)) {
      showToast(language === 'ar' ? 'رابط الصفحة مستخدم بالفعل في هذا المتجر.' : 'This page URL is already used in this store.');
      return;
    }
    page = { ...page, slug: normalizedSlug };
    if (page.id) {
      const existingPage = storePages.find(item => item.id === page.id);
      if (!existingPage || existingPage.storeId !== page.storeId || !canAccessStore(existingPage.storeId)) {
        showToast(language === 'ar' ? 'لا يمكن تعديل صفحة من متجر آخر.' : 'Cannot edit a page from another store.');
        return;
      }
      setStorePages(prev =>
        prev.map(p => (p.id === page.id ? { ...p, ...page, id: p.id, storeId: p.storeId, updatedAt: today } : p))
      );
      showToast(language === 'ar' ? 'تم تحديث محتوى الصفحة بنجاح' : 'Store page updated');
    } else {
      const newPage: StorePageItem = {
        ...page,
        id: `pg_${Date.now()}`,
        updatedAt: today
      };
      setStorePages(prev => [newPage, ...prev]);
      showToast(language === 'ar' ? 'تم إنشاء الصفحة المخصصة في المتجر' : 'Custom page created in store');
    }
  };

  const deleteStorePage = (id: string) => {
    const target = storePages.find(page => page.id === id);
    if (!target || !canAccessStore(target.storeId)) return;
    if (target.isSystem || target.type === 'home') {
      showToast(language === 'ar' ? 'لا يمكن حذف الصفحة الرئيسية أو صفحات النظام.' : 'Home and system pages cannot be deleted.');
      return;
    }
    setStorePages(prev => prev.filter(p => p.id !== id));
    showToast(language === 'ar' ? 'تم حذف الصفحة' : 'Page deleted');
  };

  // --- STORE APPS ---
  const toggleStoreApp = (appId: string, storeId: string) => {
    setStoreApps(prev =>
      prev.map(app => {
        if (app.id !== appId) return app;
        if (!canAccessStore(storeId)) return app;
        const currentIds = app.installedStoreIds || app.installedStores || [];
        const exists = currentIds.includes(storeId);
        const updatedIds = exists
          ? currentIds.filter(id => id !== storeId)
          : [...currentIds, storeId];
        return { ...app, installedStoreIds: updatedIds, installedStores: updatedIds };
      })
    );
    showToast(
      language === 'ar' ? 'تم تحديث حالة التطبيق في متجرك' : 'Store app integration updated'
    );
  };

  // --- CENTRAL TEMPLATES ---
  const addStoreTemplate = (tpl: Omit<StoreTemplatePreset, 'id'>) => {
    if (user.role !== 'super_admin') {
      showToast(language === 'ar' ? 'إضافة القوالب متاحة لمعاينة الإدارة العليا فقط.' : 'Template management is limited to the super-admin preview.');
      return;
    }
    const newTpl: StoreTemplatePreset = {
      ...tpl,
      id: `tpl_${Date.now()}`
    };
    setStoreTemplates(prev => [newTpl, ...prev]);
    appendAudit(
      `إضافة قالب متجر جديد في استوديو قبس: ${tpl.nameAr}`,
      `Added new store template preset: ${tpl.nameEn}`,
      newTpl.id
    );
    showToast(language === 'ar' ? 'تمت إضافة القالب إلى مكتبة العرض التجريبية محلياً.' : 'Template added to the local demo library.');
  };

  const triggerSystemBackup = (targetLabel?: string) => {
    appendAudit(
      `تم تسجيل طلب نسخة احتياطية محلية تجريبية (${targetLabel || 'مساحة العمل'})`,
      `Logged a local demo backup request (${targetLabel || 'workspace'})`,
      targetLabel || 'browser-local',
      'info'
    );
    showToast(
      language === 'ar'
        ? 'هذا سجل تجريبي فقط؛ لتنزيل البيانات استخدم زر النسخة الاحتياطية المحلية.'
        : 'Demo log only. Use the local backup button to download your data.'
    );
  };

  const addBankAccount = (bank: Omit<BankingAccount, 'id' | 'balance' | 'status'>) => {
    if (!bank.provider || !bank.accountName?.trim() || !bank.accountNumberMasked?.trim() || !bank.currency?.trim()) {
      showToast(language === 'ar' ? 'أكمل بيانات الحساب التجريبي المطلوبة.' : 'Complete the required demo account fields.');
      return;
    }
    const newAccount: BankingAccount = {
      ...bank,
      id: `bnk_${Date.now()}`,
      balance: 0,
      status: 'pending_verification'
    };
    setBanking(prev => [newAccount, ...prev]);
  };

  const addTicket = (t: Omit<SupportTicket, 'id' | 'ticketNumber' | 'createdAt' | 'updatedAt' | 'status'>) => {
    const ticketSubject = (t.subject || t.subjectAr || t.subjectEn || '').trim();
    const ticketMessage = (t.lastMessage || '').trim();
    if (!ticketSubject || !t.clientName?.trim() || ticketSubject.length > 160 || ticketMessage.length > 5000) {
      showToast(language === 'ar' ? 'أدخل عنواناً واسم عميل صحيحين؛ يجب ألا تتجاوز الرسالة 5000 حرف.' : 'Enter a valid subject and customer name; message must be under 5000 characters.');
      return;
    }
    const newTicket: SupportTicket = {
      ...t,
      id: `tkt_${Date.now()}`,
      ticketNumber: `TKT-${Math.floor(1000 + Math.random() * 9000)}`,
      status: 'open',
      createdAt: new Date().toISOString().replace('T', ' ').slice(0, 16),
      updatedAt: new Date().toISOString().replace('T', ' ').slice(0, 16)
    };
    setTickets(prev => [newTicket, ...prev]);
    showToast(
      language === 'ar'
        ? `تم فتح تذكرة الدعم ${newTicket.ticketNumber} بنجاح`
        : `Opened support ticket ${newTicket.ticketNumber}`
    );
  };

  const resolveTicket = (id: string) => {
    if (user.role !== 'super_admin' && user.role !== 'support_agent') {
      showToast(language === 'ar' ? 'ليس لديك صلاحية إغلاق تذاكر الدعم.' : 'You are not allowed to resolve support tickets.');
      return;
    }
    const ticket = tickets.find(item => item.id === id);
    if (!ticket || ticket.status === 'resolved') {
      showToast(language === 'ar' ? 'التذكرة غير موجودة أو مغلقة بالفعل.' : 'Ticket not found or already resolved.');
      return;
    }
    setTickets(prev =>
      prev.map(t => (t.id === id ? { ...t, status: 'resolved', updatedAt: new Date().toISOString() } : t))
    );
    showToast(language === 'ar' ? 'تم إغلاق التذكرة محلياً.' : 'Ticket resolved locally.');
  };

  const addStaff = (s: Omit<StaffMember, 'id' | 'lastActive' | 'status'>) => {
    if ((s.storeId && !canAccessStore(s.storeId)) || (s.role === 'super_admin' && user.role !== 'super_admin')) {
      showToast(language === 'ar' ? 'لا تملك صلاحية إضافة هذا العضو أو الدور.' : 'You cannot add this staff member or privileged role.');
      return;
    }
    const newMember: StaffMember = {
      ...s,
      id: `stf_${Date.now()}`,
      status: 'active',
      lastActive: 'نشط الآن'
    };
    setStaff(prev => [newMember, ...prev]);
    showToast(language === 'ar' ? 'تم إضافة عضو جديد بصلاحيات مخصصة' : 'Staff member added with custom permissions');
  };

  const changeSubscriptionPlan = (planId: 'starter' | 'growth' | 'enterprise', cycle: 'monthly' | 'annual') => {
    const targetPlan = SUBSCRIPTION_PLANS.find(p => p.id === planId) || SUBSCRIPTION_PLANS[1];
    const newPrice = cycle === 'annual' ? targetPlan.priceAnnual : targetPlan.priceMonthly;
    setSubscription({
      planId,
      billingCycle: cycle,
      renewalDate: new Date(Date.now() + (cycle === 'annual' ? 365 : 30) * 86400000).toISOString().split('T')[0],
      status: 'pending',
      currentPrice: newPrice
    });

    const newInv: Invoice = {
      id: `inv_${Date.now()}`,
      invoiceNumber: `INV-QBS-${Math.floor(1000 + Math.random() * 9000)}`,
      date: new Date().toISOString().split('T')[0],
      amount: newPrice,
      currency: 'USD',
      status: 'pending',
      descriptionAr: `اشتراك متاجر قبس — ${targetPlan.nameAr} (${cycle === 'annual' ? 'سنوي' : 'شهري'})`,
      descriptionEn: `QABS Stores Subscription — ${targetPlan.nameEn} (${cycle})`,
      clientName: user.companyName || user.name
    };
    setInvoices(prev => [newInv, ...prev]);

    showToast(
      language === 'ar'
        ? `تم تحديث اختيار الباقة التجريبي إلى: ${targetPlan.nameAr} دون تحصيل رسوم`
        : `Demo plan selection updated to: ${targetPlan.nameEn}; no payment collected`
    );
  };

  const issueRefund = (orderNumber: string, amount: number, reasonAr: string, reasonEn: string) => {
    const order = orders.find(item => item.orderNumber.trim().toLowerCase() === orderNumber.trim().toLowerCase());
    if (!order || !canAccessStore(order.storeId) || !Number.isFinite(amount) || amount <= 0 || amount > order.total) {
      showToast(language === 'ar' ? 'رقم الطلب غير موجود أو مبلغ الاسترداد غير صالح.' : 'Order not found or refund amount is invalid.');
      return;
    }
    if (refunds.some(refund => refund.orderNumber === order.orderNumber && refund.status === 'requested')) {
      showToast(language === 'ar' ? 'يوجد طلب استرداد معلّق لهذا الطلب بالفعل.' : 'A refund request is already pending for this order.');
      return;
    }
    const newRefund: RefundRecord = {
      id: `ref_${Date.now()}`,
      orderNumber: order.orderNumber,
      amount,
      currency: order.currency || 'USD',
      reasonAr,
      reasonEn,
      status: 'requested',
      date: new Date().toISOString().split('T')[0],
      customerName: order.customerName
    };
    setRefunds(prev => [newRefund, ...prev]);


    showToast(
      language === 'ar'
        ? `تم تسجيل طلب استرجاع للطلب ${orderNumber} بقيمة ${amount} دون تنفيذ تحويل مالي`
        : `Refund request recorded for order ${orderNumber}; no money was moved`
    );
  };

  const topUpCredits = (amount: number) => {
    setUser(prev => ({ ...prev, credits: prev.credits + amount }));
    showToast(
      language === 'ar'
        ? `تمت إضافة رصيد تجريبي +${amount} دون تحصيل مالي`
        : `Added +${amount} demo credits; no payment was collected`
    );
  };

  const hydrateServerStoreDrafts = async (profile: { id: string; email: string; role?: string; displayName?: string; display_name?: string }) => {
    const requestId = ++serverStoreHydrationRef.current;
    setServerStoresLoading(true);
    // Never expose browser-local demo stores as the authenticated account's server records.
    setStores([]);
    setActiveStoreId('');
    try {
      const payload = await studioApi.listStoreDrafts();
      if (requestId !== serverStoreHydrationRef.current) return;
      let serverStores = mapServerStoreDrafts(payload?.drafts || payload?.stores, profile);
      if (profile.role === 'admin' || profile.role === 'owner') {
        try {
          const reviewPayload = await studioApi.listAdminStoreReviews();
          const reviewStores = mapServerStoreDrafts(reviewPayload?.reviews, profile);
          const byId = new Map(reviewStores.map(store => [store.id, store]));
          for (const store of serverStores) {
            if (!byId.has(store.id)) byId.set(store.id, store);
          }
          serverStores = [...byId.values()];
        } catch {
          // Keep the authenticated workspace usable if the admin review queue is unavailable.
        }
      }
      if (requestId !== serverStoreHydrationRef.current) return;
      setStores(serverStores);
      setActiveStoreId(serverStores[0]?.id || '');
    } catch {
      if (requestId === serverStoreHydrationRef.current) {
        setStores([]);
        setActiveStoreId('');
      }
    } finally {
      if (requestId === serverStoreHydrationRef.current) setServerStoresLoading(false);
    }
  };

  const clearServerStoreState = () => {
    serverStoreHydrationRef.current += 1;
    setServerStoresLoading(false);
    setStores([]);
    setActiveStoreId('');
  };

  const hydrateServerRequests = async () => {
    const requestId = ++serverRequestHydrationRef.current;
    setServerRequestsLoading(true);
    setServerRequestsError(null);
    setServerRequests([]);
    try {
      const payload = await studioApi.listRequests();
      if (requestId !== serverRequestHydrationRef.current) return;
      setServerRequests(Array.isArray(payload?.requests) ? payload.requests as ServerFormationRequest[] : []);
    } catch {
      if (requestId === serverRequestHydrationRef.current) {
        setServerRequests([]);
        setServerRequestsError('requests_unavailable');
      }
    } finally {
      if (requestId === serverRequestHydrationRef.current) setServerRequestsLoading(false);
    }
  };

  const clearServerRequestState = () => {
    serverRequestHydrationRef.current += 1;
    setServerRequestsLoading(false);
    setServerRequestsError(null);
    setServerRequests([]);
  };

  const applyServerUser = (profile: { id: string; email: string; role?: string; displayName?: string; display_name?: string; businessName?: string | null; business_name?: string | null }, displayName = '', companyName = '') => {
    const normalizedEmail = String(profile.email || '').trim().toLowerCase();
    const persistedName = String(profile.displayName || profile.display_name || displayName).trim();
    const persistedBusinessName = String(profile.businessName || profile.business_name || companyName).trim();
    const mappedRole = mapServerRole(profile.role);
    if (!mappedRole) throw new Error('unsupported_server_role');
    setUser({
      id: profile.id,
      name: persistedName || normalizedEmail.split('@')[0] || 'QABS User',
      email: normalizedEmail,
      role: mappedRole,
      avatar: '',
      ...(persistedBusinessName ? { companyName: persistedBusinessName } : {}),
      credits: 0
    });
    void hydrateServerStoreDrafts({ ...profile, email: normalizedEmail, displayName: persistedName });
    void hydrateServerRequests();
  };

  useEffect(() => {
    let active = true;
    studioApi.me().then(profile => {
      if (active && profile?.id && profile?.email) applyServerUser(profile);
    }).catch(() => {
      // An unauthenticated visitor remains a guest; no demo identity is created.
    });
    return () => { active = false; };
  }, []);

  const login = async (email: string, password: string) => {
    const normalizedEmail = email.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail) || !password) {
      showToast(language === 'ar' ? 'أدخل البريد الإلكتروني وكلمة المرور.' : 'Enter your email and password.');
      return;
    }
    try {
      await studioApi.login({ email: normalizedEmail, password });
      const profile = await studioApi.me();
      if (!profile?.id || !profile?.email) throw new Error('authenticated_profile_unavailable');
      applyServerUser(profile);
      setAuthModalOpen(false);
      showToast(language === 'ar' ? 'تم تسجيل الدخول والتحقق من الجلسة.' : 'Signed in; server session verified.');
    } catch (error) {
      const message = error instanceof Error ? error.message : 'authentication_failed';
      if (message === 'unsupported_server_role') {
        // A valid session with an unknown role must not remain active in the browser.
        try { await studioApi.logout(); } catch { /* Fail closed in the UI even if revocation cannot be confirmed. */ }
      }
      showToast(language === 'ar' ? `تعذر تسجيل الدخول: ${message}` : `Sign-in failed: ${message}`);
    }
  };

  const register = async (name: string, email: string, companyName: string, password: string) => {
    const normalizedEmail = email.trim().toLowerCase();
    if (name.trim().length < 2 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail) || password.length < 12) {
      showToast(language === 'ar' ? 'أدخل اسماً وبريداً صالحاً وكلمة مرور من 12 حرفاً على الأقل.' : 'Enter a valid name, email, and a password of at least 12 characters.');
      return;
    }
    try {
      await studioApi.register({
        email: normalizedEmail,
        password,
        displayName: name.trim(),
        businessName: companyName.trim() || null,
        businessType: 'individual'
      });
      setAuthModalOpen(false);
      setAuthMode('login');
      showToast(language === 'ar'
        ? 'تم استلام طلب التسجيل. افحص بريدك الوارد والرسائل غير المرغوب فيها واضغط رابط التحقق قبل تسجيل الدخول.'
        : 'Registration request received. Check your inbox and spam folder, then use the verification link before signing in.');
    } catch (error) {
      const message = error instanceof Error ? error.message : 'registration_failed';
      showToast(language === 'ar' ? `تعذر إنشاء الحساب: ${message}` : `Account creation failed: ${message}`);
    }
  };

  const requestPasswordReset = async (email: string): Promise<boolean> => {
    const normalizedEmail = email.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
      showToast(language === 'ar' ? 'أدخل بريداً إلكترونياً صالحاً.' : 'Enter a valid email address.');
      return false;
    }
    try {
      const result = await studioApi.requestPasswordReset(normalizedEmail);
      if (result?.ok !== true) throw new Error('password_recovery_unavailable');
      return true;
    } catch (error) {
      const message = error instanceof Error ? error.message : 'password_recovery_failed';
      showToast(language === 'ar' ? `تعذر طلب رابط الاستعادة: ${message}` : `Could not request a reset link: ${message}`);
      return false;
    }
  };

  const resetPassword = async (token: string, password: string): Promise<boolean> => {
    if (!/^[a-f0-9]{64}$/i.test(token) || password.length < 12 || password.length > 128) {
      showToast(language === 'ar' ? 'الرابط غير صالح أو كلمة المرور لا تحقق الشروط.' : 'Invalid reset link or password does not meet the requirements.');
      return false;
    }
    try {
      const result = await studioApi.resetPassword({ token, password });
      if (result?.ok !== true) throw new Error('password_reset_unconfirmed');
      clearServerStoreState();
      clearServerRequestState();
      setUser({ id: 'guest', name: 'زائر متاجر قبس', email: 'guest@qabs1.store', role: 'merchant', avatar: '', credits: 0 });
      showToast(language === 'ar' ? 'تم تغيير كلمة المرور. سجّل الدخول مجدداً.' : 'Password changed. Please sign in again.');
      return true;
    } catch (error) {
      const message = error instanceof Error ? error.message : 'password_reset_failed';
      showToast(language === 'ar' ? `تعذر تغيير كلمة المرور: ${message}` : `Could not reset password: ${message}`);
      return false;
    }
  };

  const logout = async () => {
    try {
      await studioApi.logout();
    } catch (error) {
      const message = error instanceof Error ? error.message : 'logout_failed';
      showToast(language === 'ar' ? `تعذر تأكيد الخروج من الخادم: ${message}` : `Server sign-out could not be confirmed: ${message}`);
      return;
    }
    clearServerStoreState();
    clearServerRequestState();
    setUser({
      id: 'guest',
      name: 'زائر متاجر قبس',
      email: 'guest@qabs1.store',
      role: 'merchant',
      avatar: '',
      credits: 0
    });
    showToast(language === 'ar' ? 'تم تسجيل الخروج من الجلسة الخادمية.' : 'Server session signed out.');
  };

  return (
    <AppContext.Provider
      value={{
        workspaceStorageBlocked,
        verifyLocalWorkspaceUnchanged,
        language,
        setLanguage,
        theme,
        toggleTheme,
        mode,
        setMode,
        user,
        switchRole,
        companies,
        addCompany,
        submitFormationSelection,
        serverRequests,
        serverRequestsLoading,
        serverRequestsError,
        refreshServerRequests: hydrateServerRequests,
        updateCompanyStatus,
        stores,
        activeStoreId,
        setActiveStoreId,
        addStore,
        createServerStoreDraft,
        updateStoreTheme,
        updateStoreDetails,
        submitStoreForApproval,
        reviewStoreApproval,
        requestPaymentActivation,
        approveStorePayment,
        requestDomainVerification,
        verifyStoreDomain,
        saveStoreSnapshot,
        restoreStoreSnapshot,
        updateStoreSections,
        products,
        addProduct,
        updateProduct,
        deleteProduct,
        orders,
        addOrder,
        updateOrderStatus,
        customers,
        addCustomer,
        discounts,
        addDiscount,
        toggleDiscountStatus,
        shippingZones,
        addShippingZone,
        storePages,
        saveStorePage,
        deleteStorePage,
        storeApps,
        toggleStoreApp,
        storeTemplates,
        addStoreTemplate,
        triggerSystemBackup,
        banking,
        addBankAccount,
        tickets,
        addTicket,
        resolveTicket,
        staff,
        addStaff,
        auditLogs,
        subscription,
        changeSubscriptionPlan,
        invoices,
        commissions,
        refunds,
        issueRefund,
        topUpCredits,
        authModalOpen,
        setAuthModalOpen,
        authMode,
        setAuthMode,
        login,
        register,
        requestPasswordReset,
        resetPassword,
        logout,
        toastMessage,
        showToast
      }}
    >
      {children}
    </AppContext.Provider>
  );
};

export const useApp = () => {
  const context = useContext(AppContext);
  if (!context) {
    throw new Error('useApp must be used within an AppProvider');
  }
  return context;
};
