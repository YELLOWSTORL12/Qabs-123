import type {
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

export interface AppContextType {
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
  updateCompanyStatus: (id: string, status: CompanyFormation['status']) => void;
  // QABS Stores Multi-Tenant Core
  stores: StoreInstance[];
  activeStoreId: string;
  setActiveStoreId: (id: string) => void;
  addStore: (store: Omit<StoreInstance, 'id' | 'productsCount' | 'ordersCount' | 'totalRevenue' | 'createdAt'>) => void;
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
  legacyWorkspacePresent: boolean;
  restoreLocalWorkspace: (data: Record<string, unknown>) => boolean;
  verifyLocalWorkspaceUnchanged: () => boolean;
  // UI gate only; server endpoints still enforce authorization.
  authState: 'checking' | 'authenticated' | 'guest' | 'unavailable';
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
