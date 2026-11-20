# مراجعة استيراد — مراجعة تكامل المصادقة

## المصدر
- Repository: `YELLOWSTORL12/QABS-UNIFIED`
- Branch: `review/qabs-core-auth-integration-20261114`
- Source commit: `49366b58fb0ca297afacac416af0cd3c173e24ac`
- Source path: `docs/QABS_AUTH_INTEGRATION_REVIEW_AR.md`
- Source blob SHA: `848778b0c095bc15b6af1bbdeda159d95062b0f6`
- تمت مطابقة بصمة الملف بين commit المصدر وفرع الاستيراد في 2026-11-20؛ التطابق لا يثبت صحة الوظيفة أو حالة النشر.

## قرار الاستيراد
تم حفظ الوثيقة العربية كمادة مرجعية تاريخية تحت `legacy-imports/reviewed-source/` فقط. لا تمثل حالة Qabs-123 الحالية ولا تعني اعتماد أي فرع أو PR من المصدر.

## أهم ما توثقه
- عدم نسخ المصادقة القديمة مباشرة إلى Worker API متعدد المستأجرين.
- ضرورة ربط الهوية بعضوية tenant والتحقق من الصلاحيات على الخادم.
- فجوات البريد واستعادة كلمة المرور والجلسات وrate limiting وCSRF/CORS والتدقيق.
- ضرورة قيود مرجعية مركبة واختبارات عزل متعددة المستأجرين.
- عدم تطبيق migrations أو نشر Workers دون مراجعة وموافقة منفصلتين.

## حدودها
التقرير مؤرخ 2026-11-14 ويصف فروعاً وPRs ومخططاً في مستودع المصدر وقت المراجعة. أرقام PRs وحالاتها وأسماء الموارد الواردة فيه تاريخية ولا يجوز اعتبارها وصفاً للحالة الحالية في Qabs-123 أو Cloudflare. لا توجد مصادقة أو خدمة أو قاعدة بيانات أو إعدادات تشغيل تم تغييرها بهذا الاستيراد.

Documentation only. No active runtime, workflows, migrations, secrets, Cloudflare, DNS, Shopify, checkout, payments, or customer data changed. Source branch unchanged.
