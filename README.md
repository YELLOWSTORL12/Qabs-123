# QABS — MASTER UNIFIED PLATFORM TEMPLATE
## منصة قبس الرقمية المتكاملة لتأسيس الشركات والتجارة الإلكترونية والخدمات الرقمية

[![GitHub Template](https://img.shields.io/badge/GitHub-Template-gold.svg)](https://github.com/YELLOWSTORL12/Qabs-123)
[![License: Apache 2.0](https://img.shields.io/badge/License-Apache_2.0-blue.svg)](https://opensource.org/licenses/Apache-2.0)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.x-blue)](https://www.typescriptlang.org/)
[![Vite & React](https://img.shields.io/badge/Vite-8.x_React_19-teal)](https://vitejs.dev/)
[![Bilingual RTL/LTR](https://img.shields.io/badge/i18n-Arabic_RTL_%7C_English_LTR-emerald)](https://qabs1.store)
[![Security Review](https://img.shields.io/badge/Security-Review_In_Progress-yellow)](SECURITY.md)

---

> **Verified preview status (2026-12-02):** `preview.qabs1.store` is deployed from the isolated QABS preview branch and has a Cloudflare Studio Worker + D1 backend. Server persistence is implemented for account/session APIs, authenticated LLC formation-selection drafts, customer requests, store drafts, store draft content/lifecycle, and selected workspace resources. Formation selections are draft-only: no owner identity/document collection, payment, name reservation, EIN issuance, or state filing occurs. C-Corp is manual-review only and is not enabled in the preview API. Many other workspace collections/actions still use browser-local/mock state. Public registration, email login/recovery, payments, store publication, shipping, and live bank/payment activation remain disabled or unverified. The admin workspace and review actions remain disabled pending full server RBAC and audit tests. CI checks do not replace authenticated browser acceptance or a full security audit. Do not enter real customer or payment data.

## 🌟 نظرة عامة (Overview)

مستودع قالب سيادي متكامل **QABS-UNIFIED-PLATFORM-TEMPLATE** مصمم لتمكين رواد الأعمال والتجار الرقميين من إطلاق وتشغيل منظومة أعمال رقمية عالمية تشمل:
1. **خدمات تأسيس الأعمال الأمريكية للعملاء**: واجهة المعاينة تدعم LLC حالياً؛ طلبات C-Corp تتطلب مراجعة يدوية ولا تتوفر كخيار API بعد. تشمل المساعدة طلب EIN والوكيل المسجل وفق الأهلية؛ لا تُعرض خدمات تأسيس الشركات البريطانية.
2. **إدارة المتاجر المتعددة (Multi-Store & Store Builder)**: بنية عزل تامة للمستأجرين، دعم النطاقات الخاصة، وإدارة الكتالوج والمخزون والطلبات.
3. **تهيئة وربط حلول الدفع وحسابات الأعمال وفق أهلية العميل ومتطلبات كل مزوّد؛ لا يعني عرض الخدمة أن أي بوابة أو حساب مصرفي مفعّل تلقائياً.
4. **نظام الاشتراكات والفوترة والأرصدة**: باقات شهرية وسنوية، محفظة أرصدة مسبقة الدفع، فواتير ضريبية، سجل عمولات، واستردادات مالية.
5. **استوديو الذكاء الاصطناعي للأعمال**: محرك لصياغة القرارات القانونية وكتابة الأوصاف التسويقية وحملات الإعلانات.
6. **لوحة تحكم الإدارة العليا (Super Admin Master)**: حوكمة المستأجرين، مصفوفة الصلاحيات RBAC، وسجل تدقيق أمني غير قابل للتعديل.
7. **التكامل مع Shopify و Cloudflare Pages**: دعم النشر المباشر على الحافة Edge وتصدير قوالب شوبيفاي.

---

## 🏛️ هيكل الوحدات المستقلة (12 Subsystems)

تم تقسيم المشروع إلى 12 وحدة مستقلة مع واجهات برمجية واضحة ومحددة:

```
QABS-UNIFIED-PLATFORM-TEMPLATE/
├── qabs-core/                  # النواة المشتركة وإدارة الحالة واللغات
├── qabs-admin/                 # لوحة تحكم الإدارة العليا Super Admin وسجلات التدقيق
├── qabs-customer-dashboard/    # بوابة العميل والتاجر وإدارة الشركات والطلبات
├── qabs-store-builder/         # محرك تصميم وتخصيص المتاجر المستقلة وإدارة الكتالوج
├── qabs-multi-store/           # معمارية عزل المستأجرين والنطاقات المخصصة
├── qabs-formation/             # خدمات تأسيس الأعمال الأمريكية للعملاء والوكيل المسجل
├── qabs-compliance/            # تقويم الامتثال السنوي وتجديدات سكرتير الولاية
├── qabs-payments/              # تجهيز طلبات بوابات الدفع Stripe, Tap, Moyasar, PayPal؛ التفعيل الحي غير متاح في المعاينة
├── qabs-billing/               # نظام الاشتراكات، المحفظة مسبقة الدفع، والفواتير
├── qabs-ai/                    # استوديو الذكاء الاصطناعي للأعمال عبر Gemini
├── qabs-crm/                   # مركز التذاكر والدعم الفني والاستشارات
└── qabs-integrations/          # جسور التكامل مع Shopify Storefront و Cloudflare Edge
```

---

## 🚀 البدء السريع (Quickstart)

### المتطلبات الأساسية
- Node.js 20+ أو Bun 1.1+
- Git

### التثبيت والتشغيل المحلي
```bash
# 1. استنساخ القالب
git clone https://github.com/velouraa12-design/QABS-UNIFIED-PLATFORM-TEMPLATE.git
cd QABS-UNIFIED-PLATFORM-TEMPLATE

# 2. تثبيت الاعتماديات
npm install

# 3. إعداد متغيرات البيئة
cp .env.example .env

# 4. تشغيل خادم التطوير المحلي
npm run dev
```

افتح المتصفح على: `http://localhost:3000`

---

## 🎨 الهوية البصرية والتخصيص

- **الألوان الرسمية**: الكحلي السيادي الفاخر (`#03131D` / `#082030`)، الذهبي الدافئ (`#D4AF37`)، وتيل قبس المميز (`#00A389`).
- **الخطوط المعتمدة**: خط `Cairo` للعربية وخط `Plus Jakarta Sans` للإنجليزية، مع `JetBrains Mono` للبيانات المالية والأرقام المتناسقة (`tabular-nums`).
- **المحرر المباشر (Live Visual CMS)**: يدعم تخصيص كافة النصوص، الروابط، الصور، والصفحات الإضافية وحفظها في المتصفح في الوقت الفعلي.

---

## 🔒 الأمان والتراخيص

- **فحص أسرار محدود في CI**: يجري فحص أنماط محددة فقط؛ لا يمثل شهادة خلو شاملة من الأسرار. لا تُحفظ مفاتيح الإنتاج أو بيانات العملاء في Git.
- **التراخيص**: مرخص بموجب رخصة **Apache License 2.0** المتوافقة والمفتوحة المصدر.

---

## 📞 الدعم والتواصل
- الموقع الرسمي: [qabs1.store](https://qabs1.store)
- بوابة العملاء: [portal.qabs1.store](https://portal.qabs1.store)
- واتساب الدعم الفني: `+159 710 784 967`


## Historical snapshots

The `legacy-imports/` directory is retained for reference and migration history only. It is not the active application source and its old service lists, sample data, URLs, or integration claims must not be treated as current QABS offerings or live capabilities.
