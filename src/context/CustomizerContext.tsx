import React, { createContext, useContext, useState, useEffect } from 'react';

export interface CustomPage {
  id: string;
  slug: string;
  titleAr: string;
  titleEn: string;
  contentAr: string;
  contentEn: string;
  active: boolean;
}

export interface SiteContent {
  heroBadgeAr: string;
  heroBadgeEn: string;
  heroTitleAr: string;
  heroTitleEn: string;
  heroSubtitleAr: string;
  heroSubtitleEn: string;
  heroCtaTextAr: string;
  heroCtaTextEn: string;
  heroCtaLink: string;
  heroImageUrl: string;
  cardImageUrl: string;
  whatsappNumber: string;
  storeDomain: string;
  showcasePackageTitleAr: string;
  showcasePackageTitleEn: string;
  showcasePrice: number;
  showcaseFeaturesAr: string[];
  showcaseFeaturesEn: string[];
  customPages: CustomPage[];
}

const DEFAULT_SITE_CONTENT: SiteContent = {
  heroBadgeAr: 'باقة انطلاقة الدفع العالمي',
  heroBadgeEn: 'Global Payments Launch Package',
  heroTitleAr: 'خلّ تجارتك تنطلق عالميًا مع قبس!',
  heroTitleEn: 'Propel Your Global Commerce with QABS!',
  heroSubtitleAr:
    'نساعدك على مراجعة خيارات تأسيس الشركات وتجهيز طلبات EIN وبوابات الدفع والحسابات الدولية، وفق أهلية بلد الإقامة والنشاط ومتطلبات الجهات.',
  heroSubtitleEn:
    'Assistance with company-formation options, EIN applications, payment-provider documents and international banking requests, subject to country, activity and provider eligibility.',
  heroCtaTextAr: 'ابدأ الآن — اطلب مراجعة باقتك',
  heroCtaTextEn: 'Start Now — Review Package',
  heroCtaLink: 'https://qabs1.store',
  heroImageUrl: '/src/assets/images/qabs_global_hero_1794351468325.jpg',
  cardImageUrl: '/src/assets/images/qabs_banking_card_1794351469053.jpg',
  whatsappNumber: '',
  storeDomain: 'qabs1.store',
  showcasePackageTitleAr: 'باقة انطلاقة الدفع العالمي المتكاملة',
  showcasePackageTitleEn: 'Global Formation & Payment Application Assistance',
  showcasePrice: 349,
  showcaseFeaturesAr: [
    'مساعدة في إعداد وتقديم طلب LLC وفق الولاية والأهلية',
    'تجهيز مستندات طلب Stripe وPayPal؛ قرار القبول لدى المزود',
    'مساعدة في طلب EIN وفق متطلبات IRS',
    'تنسيق الوكيل المسجل والعنوان للسنة الأولى بعد تأكيد التوفر'
  ],
  showcaseFeaturesEn: [
    'Assistance with US LLC application, subject to eligibility',
    'Stripe & PayPal application preparation; approval is not guaranteed',
    'Assistance with EIN application under IRS requirements',
    'Registered-agent and address coordination subject to availability'
  ],
  customPages: [
    {
      id: 'page_01',
      slug: 'about-us',
      titleAr: 'عن قبس الرقمية',
      titleEn: 'About QABS',
      contentAr: 'قبس الرقمية منصة خدمات تساعد رواد الأعمال والتجار العرب على مراجعة خيارات تأسيس الأعمال وتجهيز طلبات الدفع وإدارة المتاجر، وفق الأهلية ومتطلبات الجهات ومزودي الخدمة.',
      contentEn: 'QABS is a digital-services platform helping entrepreneurs review business-formation options, prepare payment-provider applications, and manage stores subject to eligibility and provider requirements.',
      active: true
    },
    {
      id: 'page_02',
      slug: 'privacy-policy',
      titleAr: 'سياسة الخصوصية والأمان',
      titleEn: 'Privacy & Security Policy',
      contentAr: 'نوضح في سياسة الخصوصية البيانات التي تُجمع وكيفية استخدامها وحقوق المستخدم. لا ترفع بيانات حقيقية إلى بيئة المعاينة، وتخضع الخدمات الخارجية لسياساتها الخاصة.',
      contentEn: 'Our privacy notice explains data use and user rights. Do not submit real customer data to the preview environment; third-party services remain subject to their own policies.',
      active: true
    }
  ]
};

interface CustomizerContextType {
  siteContent: SiteContent;
  updateSiteContent: (updates: Partial<SiteContent>) => void;
  resetToDefault: () => void;
  editorOpen: boolean;
  setEditorOpen: (open: boolean) => void;
  addCustomPage: (page: Omit<CustomPage, 'id'>) => void;
  updateCustomPage: (id: string, updates: Partial<CustomPage>) => void;
  deleteCustomPage: (id: string) => void;
}

const CustomizerContext = createContext<CustomizerContextType | undefined>(undefined);

export const CustomizerProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [siteContent, setSiteContent] = useState<SiteContent>(() => {
    try {
      const saved = localStorage.getItem('qabs_site_content');
      if (saved) {
        const parsed = JSON.parse(saved) as Partial<SiteContent>;
        const savedNumber = typeof parsed.whatsappNumber === 'string' ? parsed.whatsappNumber : '';
        const digits = savedNumber.replace(/\D/g, '');
        return {
          ...DEFAULT_SITE_CONTENT,
          ...parsed,
          // This was an unverified placeholder contact; keep it hidden until the owner confirms a real number.
          whatsappNumber: digits === '159710784967' ? '' : savedNumber
        };
      }
    } catch {}
    return DEFAULT_SITE_CONTENT;
  });

  const [editorOpen, setEditorOpen] = useState(false);

  useEffect(() => {
    try {
      localStorage.setItem('qabs_site_content', JSON.stringify(siteContent));
    } catch {}
  }, [siteContent]);

  const updateSiteContent = (updates: Partial<SiteContent>) => {
    setSiteContent(prev => ({ ...prev, ...updates }));
  };

  const resetToDefault = () => {
    setSiteContent(DEFAULT_SITE_CONTENT);
  };

  const addCustomPage = (page: Omit<CustomPage, 'id'>) => {
    const newPage: CustomPage = { ...page, id: `page_${Date.now()}` };
    setSiteContent(prev => ({ ...prev, customPages: [...prev.customPages, newPage] }));
  };

  const updateCustomPage = (id: string, updates: Partial<CustomPage>) => {
    setSiteContent(prev => ({
      ...prev,
      customPages: prev.customPages.map(p => (p.id === id ? { ...p, ...updates } : p))
    }));
  };

  const deleteCustomPage = (id: string) => {
    setSiteContent(prev => ({
      ...prev,
      customPages: prev.customPages.filter(p => p.id !== id)
    }));
  };

  return (
    <CustomizerContext.Provider
      value={{
        siteContent,
        updateSiteContent,
        resetToDefault,
        editorOpen,
        setEditorOpen,
        addCustomPage,
        updateCustomPage,
        deleteCustomPage
      }}
    >
      {children}
    </CustomizerContext.Provider>
  );
};

export const useCustomizer = () => {
  const context = useContext(CustomizerContext);
  if (!context) {
    throw new Error('useCustomizer must be used within a CustomizerProvider');
  }
  return context;
};
