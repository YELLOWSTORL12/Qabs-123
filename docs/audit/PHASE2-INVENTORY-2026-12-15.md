# جرد المرحلة الثانية لتوحيد قبس — تقرير أولي موثق
تاريخ الفحص: 2026-12-15
المستودع: YELLOWSTORL12/Qabs-123
نطاق هذا التقرير: جرد حي للفروع ومقارنة عينات عالية الأولوية وفحص بنية النسخة الرئيسية والنسخ المؤرشفة. هذا تقرير مرحلي وليس إعلان اكتمال المرحلة الثانية.

## ضوابط التنفيذ
- بدأ فرع العمل هذا من خط الأساس `d6872add10f81e9dad8a8793039a16774f57dbd8`.
- لم يتم تعديل `main` أو أي فرع قديم.
- لم تُحذف أو تُعدّل أي نسخة مرجعية قديمة.
- لم تُغيّر بيانات إنتاج أو أسرار أو إعدادات نشر.
- لم يتم تنفيذ نشر أو ترحيل قاعدة بيانات.

## 1. الفروع
تم استنفاد صفحات بحث الفروع الخمس (100 عنصر كحد أقصى لكل صفحة) وعُثر على 301 مرجع فرع في المستودع المركزي. تتوزع الأسماء على عائلات كثيرة، منها: audit، backup، chore، ci، claude، deploy، docs، experiment، feat/feature، fix، integration، migration، preview، release، review، siu، staging، template، test، unified، work، وqabs.

ملاحظات:
- وجود اسم فرع لا يثبت أن محتواه دُمج أو أن تاريخه محفوظ في النسخة الرئيسية.
- فرع `backup/main-baseline-20261215-d6872ad` مطابق لـ`main` عند المقارنة: identical، بلا commits إضافية أو ملفات مختلفة.
- فرع `backup/pre-unification-2026-12-15` متأخر عن `main` بمقدار commitين.
- جرى استنفاد صفحات تعداد الفروع، لكن لم تتم مقارنة كل فرع من الـ301؛ المقارنة التفصيلية أدناه عينة أولوية فقط.

## 2. مقارنة عينات الفروع ذات الأولوية
تمت المقارنة مقابل `main`:

| الفرع | Ahead | Behind | الملفات المتغيرة | النتيجة الأولية |
|---|---:|---:|---:|---|
| `backup/main-baseline-20261215-d6872ad` | 0 | 0 | 0 | نسخة مرجعية مطابقة |
| `backup/pre-unification-2026-12-15` | 0 | 2 | لا اختلاف محتوى معروض | نسخة أقدم؛ تحفظ للمراجعة |
| `feat/supabase-auth-foundation-20261212` | 6 | 2 | 3 | أساس مصادقة Supabase ومهاجرات؛ غير مدمج |
| `feat/studio-readonly-domain-adapters-20261215` | 8 | 2 | 7 | جسر هوية وقراءات Studio؛ يلزم تتبع ما دُمج من فرعه |
| `feat/studio-readonly-domain-adapters-20261215-main` | 2 | 2 | 2 | نسخة فرعية أصغر مرتبطة بـPR 264 |
| `qabs/supabase-identity-bridge-plan` | 6 | 2 | 5 | تداخل موضوعي مع فرع Supabase؛ يلزم إزالة الالتباس قبل اختيار مرجع |
| `feature/qabs-native-inventory-ledger-20261211` | 13 | 2 | 5 | تغييرات متجر/مخزون معزولة |
| `feature/qabs-stores-functional-foundation-20261211` | 1 | 2 | 1 | تعديل محدود على واجهة المتاجر |
| `feat/qabs-auth-workspace-integration-20261121` | 9 | 42 | 4 | فرع قديم متباعد؛ لا يُدمج مباشرة |
| `feat/phase2-services-integrations-isolated-20261124` | 39 | 9 | 18 | عمل خدمات وD1 معزول؛ يحتاج مراجعة مستقلة |

تعذرت مقارنة مرجعَي `integration/qabs-unified` و`migration/consolidate-repositories` عبر نقطة مقارنة GitHub في هذه الجولة (استجابة 404)، رغم ظهورهما في قائمة أسماء الفروع؛ يلزم التحقق من مرجع كل منهما قبل تصنيف محتواه.

## 3. دلائل النسخ المتكررة داخل المستودع
تم فحص SHA للملف `src/components/TemplateHubView.tsx` في أربعة مواقع:

| المسار | Blob SHA | الحكم |
|---|---|---|
| `src/components/TemplateHubView.tsx` | `16906eea95f5850a0195bd9dfab6a45bd657b911` | نسخة الجذر الحالية |
| `legacy-imports/qabs-hyphen/main/src/components/TemplateHubView.tsx` | `c2b8e7b95360c71a5afc18279542e1dbe8a89f56` | نسخة أرشيفية |
| `legacy-imports/hyphenated-qabs1-store/main/src/components/TemplateHubView.tsx` | `c2b8e7b95360c71a5afc18279542e1dbe8a89f56` | مطابقة بايتياً للنسخة الأرشيفية السابقة |
| `legacy-imports/repositories/qwer/main/src/components/TemplateHubView.tsx` | `225c4ee37c2e3e5eae251e38e8b498199e082703` | نسخة مختلفة وكبيرة؛ ليست نسخة مطابقة |

النتيجة: ثبت تكرار مطابق واحد على الأقل بين أرشيفي `qabs-hyphen` و`hyphenated-qabs1-store` لهذا الملف المحدد. نسخة الجذر ونسخة qwer مختلفتان. لم يُحذف أو يُعدّل أي ملف.

كما أن `src/components/AdminView.tsx` في الجذر يختلف عن النسخة المؤرشفة في `legacy-imports/qabs-hyphen/main` (SHA مختلف وحجم مختلف)، لذلك لا يصح استبدال النسخة الحالية بنسخة الأرشيف اعتماداً على تشابه الاسم.

## 4. صورة بنية النسخة الرئيسية
- `README.md` يصف الواجهة الحالية صراحةً بأنها معاينة عرض محلية في المتصفح، وينفي جاهزية مصادقة الإنتاج واستمرارية بيانات العملاء وعزل المستأجرين والمدفوعات الحية.
- `package.json` يحدد React/Vite وTypeScript، ويعرض أوامر build/lint/test؛ وجود Express ضمن الاعتماديات لا يثبت وجود API موحد عامل.
- `wrangler.jsonc` يضبط Workers Static Assets من `dist` فقط، ولا يحتوي ربط D1 أو Worker مصادقة.
- `migrations/0001_qabs_core.sql` يحتوي مخطط D1 أولياً للمستخدمين والجلسات والأدوار والمتاجر والطلبات والفواتير وسجل التدقيق؛ وجود ملف migration في Git لا يثبت تطبيقه على قاعدة بيانات.
- `docs/READY-STARTER-KIT-AR.md` يؤكد أن Worker المصادقة غير مثبت أنه منشور أو موصول بالواجهة أو D1، وأن التسجيل والتحقق بالبريد واستعادة كلمة المرور ما زالت مقيدة.

الاستنتاج: النسخة الرئيسية هي مرجع الواجهة والـCI الحالي، لكنها ليست دليلاً على اكتمال Backend موحد أو جاهزية إنتاجية.

## 5. حالة أعمال المصادقة وواجهات القراءة — تحديث 2026-12-15
- PR #263 مدمج: أضاف خطة جسر هوية Supabase للقراءة والاستعداد فقط؛ لا يفعّل تسجيل دخول مزدوجاً ولا يغيّر مصدر حقيقة الهوية.
- PR #264 مدمج: أضاف محولات قراءة طلبات الخدمات والدعم؛ لا يربط بقية وحدات مساحة العمل ولا يجعل الفوترة أو التجارة حية.
- PR #261 وPR #262 نسختان أقدم من أعمال المصادقة والجسر، ولا يُعتمد عليهما للدمج؛ أُنشئ بدلاً منهما PR #267 وPR #268 على خط الأساس الحالي.
- PR #267 مفتوح ومسودة وقابل للدمج تقنياً؛ يضم ملفات أساس Supabase وترحيل صلاحية قراءة محدودة لـ`service_role`. CI على HEAD `2d26780af0f31dd099eb4f7e9a26118af7ae024f` نجح في التشغيل #1923. الترحيل الإضافي لم يُطبق على قاعدة البيانات.
- PR #268 مفتوح ومسودة وقابل للدمج تقنياً؛ يضيف جسر ملف شخصي للقراءة فقط واختباراته، لكنه لا يوصله بمسار HTTP. CI على HEAD `27e53755da1f950958a1b34ced1157aecb3b4891` نجح في التشغيل #1924. يعتمد تشغيل الجسر فعلياً على مراجعة صلاحية القراءة في #267 وتأكيد مصدر معرّف المستخدم القديم.
- Issue #265 ما زالت مفتوحة ولا توجد تعليقات عليها وقت الفحص.

## 6. التحقق والـCI
- خط الأساس `d6872add10f81e9dad8a8793039a16774f57dbd8`: تشغيل Actions رقم `49434426113` انتهى `success`.
- PR #263: تشغيل CI رقم #1919 انتهى `success`.
- PR #267: تشغيل CI رقم #1923 انتهى `success`.
- PR #268: تشغيل CI رقم #1924 انتهى `success`.
- PR #266 (هذا التقرير): تشغيل CI رقم #1920 انتهى `success`.
- نجاح CI لا يثبت سلامة كل الفروع أو اكتمال تكاملات الإنتاج؛ كما أن بعض أوصاف PR تشير إلى اختبارات تكامل لم تُنفذ أو ما زالت مطلوبة.

## 7. المخاطر والعوائق
1. 301 فرع في المستودع المركزي تعني أن تعداد الأسماء وحده غير كافٍ؛ يلزم فحص رؤوس الفروع ومقارنة كل مجموعة قبل قرار الدمج أو العزل.
2. توجد مجموعات فروع متداخلة للمصادقة وSupabase، وبعضها متباعد عن main؛ الدمج المباشر قد يعيد تغييرات قديمة أو يتسبب بتعارضات.
3. النسخ المؤرشفة لا تحفظ بالضرورة رسم Git الأصلي أو تاريخ commits؛ المستند التاريخي `legacy-imports/BRANCH_MIGRATION_INVENTORY_2026-11-20.md` ينبه إلى أن snapshot لا يعادل نقل تاريخ Git كاملاً.
4. ملفات مخطط SQL والمهاجرات لا تثبت تطبيقاً على قواعد الإنتاج أو المعاينة.
5. بعض إعدادات Cloudflare القديمة ضمن الأرشيف قد تكون خاصة ببيئات سابقة؛ لا تُستخدم للنشر قبل تدقيقها.
6. فحص SHA لملف واحد يثبت التطابق لذلك الملف فقط، ولا يكفي لإعلان أن مستودعين أو مجلدين متطابقان بالكامل.

## 8. الخطوة التالية
- استكمال المقارنة الآلية لجميع فروع المستودع الـ301، وتجميعها حسب عائلات العمل، مع أولوية security/auth/integration/migration/feature.
- استرجاع بيانات رؤوس الفروع وتحديد الفروع التي لا يمكن مقارنتها.
- استخراج manifests للنسخ المؤرشفة ومقارنة hashes على مستوى الملفات، مع إبقاء الملفات القديمة كما هي.
- إعداد مصفوفة مرجع معتمد لكل مجال: واجهة، API، Worker، D1، Supabase Auth، تخزين، متجر ومدفوعات.
- بعد اكتمال الجرد فقط، تقديم خطة عزل قابلة للمراجعة وفتح PR منفصل؛ لا حذف ولا دمج تلقائي.

**حالة المرحلة الثانية: جرد أولي موثق؛ غير مكتملة.** لا تعتمد المرحلة الثالثة قبل استكمال المقارنة الشاملة ومراجعة المالك.


## 9. استكمال المقارنة الشاملة للفروع — تحديث 2026-12-15
أُعيد تعداد الفروع بعد استكمال المقارنة، وكانت النتيجة:
- إجمالي مراجع الفروع: 303، منها `main`.
- الفروع الأخرى: 302.
- تمت مقارنة الفروع الـ302 جميعها مع `main` عبر GitHub Compare؛ لم تظهر أخطاء مقارنة في هذه الجولة.
- لذلك يُصحح العدد الوارد في القسم الأول: العدد الصحيح 303 مرجعاً إجمالاً (302 فرعاً غير main)، وليس 301.

### عائلات كبيرة ومتباعدة تحتاج مراجعة خاصة
| الفرع | Ahead | Behind | ملفات مقارنة |
|---|---:|---:|---:|
| `release/portal-ready-candidate-20261203` | 348 | 7 | 75 |
| `fix/preview-store-coming-soon-20261202` | 343 | 7 | 70 |
| `fix/preview-billing-coming-soon-20261202` | 342 | 7 | 71 |
| `fix/preview-login-studio-alias-20261202` | 342 | 7 | 70 |
| `fix/preview-studio-alias-routing-20261202` | 342 | 7 | 70 |
| `fix/preview-verified-auth-20261203` | 342 | 7 | 70 |
| `test/auth-verification-failures-20261203` | 340 | 7 | 69 |
| `test/sqlite-store-owner-isolation-20261203` | 340 | 7 | 70 |
| `work/qabs-integration-ci-validation-20261126` | 320 | 9 | 111 |
| `integration/qabs-unified-20261126` | 311 | 9 | 111 |
| `work/fix-preview-registration-acceptance-20261211` | 256 | 7 | 145 |
| `work/store-service-safety-20261211` | 256 | 7 | 145 |
| `migration/cloudflare-source-of-truth-20261120` | 80 | 277 | 300 |
| `migration/consolidate-repositories-20261120` | 5 | 278 | 189 |

الأرقام Ahead/Behind تصف تاريخ commits بالنسبة إلى main، ولا تعني أن كل التغييرات جديدة أو جاهزة للدمج. عدد الملفات هو عدد الملفات التي أرجعها Compare لذلك الزوج، وليس إثباتاً بأن جميعها آمنة أو مستخدمة في الإنتاج.

### مقارنات بين الفروع المتقاربة
- `release/portal-ready-candidate-20261203` و`fix/preview-billing-coming-soon-20261202` متقاربان جداً؛ الفارق بينهما صغير (1 commit مقابل 7 commits في الاتجاه المقابل) مع 4 ملفات ظاهرة في المقارنة. لا حاجة لاعتبارهما مصدرين مستقلين قبل فحص فرق الملفات.
- `fix/preview-billing-coming-soon-20261202` و`fix/preview-login-studio-alias-20261202` يختلفان في commits و4 ملفات؛ يبدو أنهما من عائلة تنفيذ واحدة مع تعديلات إضافية.
- `work/fix-preview-registration-acceptance-20261211` و`work/store-service-safety-20261211` بينهما فرق ضيق (1 commit لكل اتجاه وملفان ظاهران).
- `feat/esi-api-unification-20261205` و`feat/billing-readonly-api-20261205` يظهران علاقة سلف/لاحق مباشرة في المقارنة، وليس خطين مستقلين.
- `migration/consolidate-repositories-20261120` و`migration/import-unified-platform-app-20261120` متباعدان مع فرق 300 ملف؛ يجب مقارنة محتويات الأرشيف وتاريخ الاستيراد قبل اعتماد أيهما.
- `feat/supabase-auth-foundation-20261212` و`fix/supabase-auth-foundation-current-main-20261215` يتشاركان مجموعة تغييرات المصادقة لكنهما متباعدان في التاريخ؛ لا تُدمج المهاجرات من كليهما دون مراجعة ترتيبها وتكرارها.
- `feat/supabase-profile-bridge` و`fix/supabase-profile-bridge-current-main-20261215` أيضاً ليسا متطابقين تاريخياً؛ يلزم اعتماد نسخة واحدة بعد مراجعة الفرق والاختبارات.

### تصنيف أولي للمخاطر بعد المقارنة الشاملة
1. **أولوية مرتفعة — فروع ذات مئات commits:** فروع preview/release/work وintegration المذكورة أعلاه؛ يجب فحص محتواها وCI ومصادرها قبل أي قرار.
2. **أولوية مرتفعة — مجموعات backend والمهاجرات:** فروع auth/Supabase وD1 وCloudflare؛ لا تطبق migrations ولا توصل الخدمات إلى الإنتاج بناءً على وجودها في الفروع.
3. **أولوية متوسطة — فروع واجهات وتجارب المتاجر:** تفصل حسب المجال، مع التأكد من عدم تكرار التغييرات نفسها في Worker أو الواجهة.
4. **أرشيفات ومراجعات:** فروع migration/review التي تضيف مستندات أو snapshots؛ يجب تمييز ملفات المصدر عن النسخ المنقولة وتوثيق hashes.

### CI لطلب المراجعة #266
تم التحقق من commit التقرير `7473c52865376b949b7e7a4cec3c5bf65e7258a8`:
- GitHub Actions run #1920 انتهى `completed/success`.
- فحص commit status أعاد قائمة statuses فارغة؛ لكن سجل workflow يؤكد نجاح CI.
- لذلك اجتاز commit التقرير مسار CI المسجل، مع بقاء PR #266 Draft للمراجعة وعدم اعتبار ذلك بديلاً عن استكمال الجرد.

**النتيجة المحدثة:** اكتملت مقارنة تاريخ Git لجميع الفروع الـ302 مع `main`، لكن لم يكتمل بعد فحص محتوى كل الفروع وملفاتها أو manifest hashes للنسخ الأرشيفية. المرحلة الثانية ما زالت مفتوحة، ولا يُسمح بالانتقال للمرحلة الثالثة أو حذف/دمج النسخ بناءً على مقارنة التاريخ وحدها.


## 10. فحص محتوى الفروع المتقاربة والمهاجرات — تحديث 2026-12-15

### مجموعة Preview / Release
تمت مراجعة الفروق الرئيسية لخمسة فروع:
- `release/portal-ready-candidate-20261203`: 348 ahead / 7 behind / 75 ملفاً.
- `fix/preview-store-coming-soon-20261202`: 343 / 7 / 70.
- `fix/preview-billing-coming-soon-20261202`: 342 / 7 / 71.
- `fix/preview-login-studio-alias-20261202`: 342 / 7 / 70.
- `fix/preview-verified-auth-20261203`: 342 / 7 / 70.

مقارنة مباشرة:
- فرع `fix/preview-store-coming-soon` خلف release بخمسة commits ولا توجد ملفات فرق إضافية في اتجاه المقارنة.
- فرع billing مقارنةً بـrelease متباعد بمقدار 1 commit مقابل 7، مع أربعة ملفات اختلاف: `src/App.tsx` و`src/components/BillingComingSoon.tsx` و`src/components/Header.tsx` و`tests/billing-coming-soon.test.mjs`.

الملفات المهمة التي ظهرت في عينة release:
- `wrangler.jsonc` يعرّف Pages output من `dist` ويربط Service Binding باسم `STUDIO_API` إلى `qabs-179-auth-preview`. هذا تعريف إعداد وليس دليلاً على أن الخدمة منشورة أو أن الربط يعمل.
- migration `0001_store_draft_lifecycle.sql` يضيف جدول حالة مراجعة منفصلاً ومسار أحداث مرتبطاً بـ`store_drafts` و`users`. لم يُختبر تطبيقه على قاعدة فعلية ولم يُنفذ.
- `src/services/studioApi.mjs` يستخدم `/studio/api` وطلبات same-origin وCSRF للعمليات المعدّلة، ويغلق صلاحيات الأدوار غير المعروفة؛ لكن وجود عميل الواجهة لا يثبت وجود Worker/API خلفه أو نشره.

**الحكم:** هذه الفروع عائلة preview/release متقاربة وليست نسخاً مستقلة بالكامل. فرع release مرشح للمراجعة المعمارية فقط، وليس مرجعاً معتمداً أو جاهزاً للدمج.

### مجموعة Integration / CI
- `work/qabs-integration-ci-validation-20261126`: 320 ahead / 9 behind / 111 ملفاً.
- `integration/qabs-unified-20261126`: 311 / 9 / 111.
- المقارنة المباشرة بينهما أظهرت 2 commits مقابل 11، وخمسة ملفات اختلاف، منها:
  - `.github/workflows/ci.yml`
  - `.github/workflows/phase2-d1-seed.yml`
  - `docs/QABS_LOCAL_ACCEPTANCE.md`
  - `docs/phase2-isolated-test-preparation.md`
  - `tests/staging-wrangler-manifest.test.mjs`

فحص عينة من `work/qabs-integration-ci-validation`:
- `wrangler.jsonc` الجذري يعرّف أصول static من `dist` ولا يعرّف D1.
- يوجد Worker معزول منفصل يعرّف D1 staging باسم `qabs-isolated-staging-db-20261110` وR2 staging، إضافة إلى Service Bindings لخدمات staging أخرى.
- migration `0002_seven_role_grants.sql` يعيد بناء جدول grants لفرض قائمة أدوار محددة، وينص تعليقها على التنفيذ المحلي فقط وبـbatch ذري، وعدم تطبيقها عن بعد دون backup وموافقة.

**الحكم:** فرعا integration ليسا قابلين للاستبدال دون مراجعة اختلافات CI وseed workflow واختبار manifest. كما أن وجود إعدادات D1/R2 في Worker فرعي لا يعني أن التطبيق الجذري موصول بها.

### D1 / Cloudflare ومصدر الحقيقة
- فرع `migration/cloudflare-source-of-truth-20261120` يحتوي 300 ملف فرق عن main، منها snapshots متعددة لقواعد D1 ومخططات مجزأة.
- README الخاص بالمجلد يصرح بأن snapshots مرجعية/جنائية للقراءة فقط، وليست migrations معتمدة، ويوصي بالمقارنة مع migration set واختبار كل هدف في قاعدة معزولة قبل أي تطبيق.
- العينة المقروءة من snapshot `qabs-auth-staging-20261115/schema.sql` تحتوي جداول tenant-scoped مثل `credit_ledger` و`orders` و`products` و`store_memberships`، إضافة إلى auth tokens/rate limits وأدوار منصة. هذا يختلف بنيوياً عن مخطط `main/migrations/0001_qabs_core.sql` الأبسط الذي يعرّف users/roles/stores/service_requests/invoices دون نفس نموذج tenants.
- لا يجوز اعتبار أي snapshot «مصدر الحقيقة» لمجرد اسمه؛ يجب تحديد قاعدة البيانات والبيئة والنسخة الفعلية ومقارنة القيود والفهارس ثم كتابة migration انتقالية قابلة للاختبار.

### الأرشيفات
- `migration/consolidate-repositories-20261120` يعرض 189 ملف فرق، منها نسخ كاملة أو شبه كاملة تحت `legacy-imports` مثل `qabs-hyphen` و`hyphenated-qabs1-store`، بما فيها ملفات AuthModal وBillingSubscriptionView وStoreBuilderView وواجهات API.
- هذا يؤكد أن المستودع يحتوي أشجاراً مؤرشفة متعددة، لكنه لا يثبت تطابق مجلدات كاملة. فحص SHA السابق يثبت تطابق ملف TemplateHubView المحدد فقط بين مسارين أرشيفيين.
- بعض مراجع الفروع التي ظهرت في سجل المقارنات السابق لم تعد قابلة للوصول عبر compare endpoint (404)، ومنها أسماء Supabase Auth/Profile Bridge وبعض migration import؛ لا تُصنف على أنها محذوفة أو فارغة قبل إعادة التحقق من وجود refs الفعلية. المرجع `feat/supabase-profile-bridge` متاح، ومقارنته مع main أظهرت فرقاً في 3 ملفات، منها Worker bridge وخطة معمارية واختبارات، لكنه لا يثبت اكتمال دمج الهوية أو نشر الجسر.

### قرار التدقيق
1. لا يُعتمد أي فرع من Preview/Release أو Integration كمرجع نهائي الآن.
2. لا تُطبق migrations من الفروع أو snapshots على أي D1 بعيد.
3. تبقى النسخ القديمة والأرشيفات دون تعديل أو حذف.
4. يلزم في الجولة التالية استخراج manifest/hash شامل لمجلدات الأرشيف ومقارنة migration sets في قواعد معزولة، ثم تدقيق CI والاعتماديات لكل مرشح.
5. هذه الجولة فحص محتوى انتقائي لملفات مهمة، وليست مراجعة كل ملفات الفروع الـ302.

**حالة المرحلة الثانية بعد هذا التحديث: ما زالت غير مكتملة.** اكتمل تعداد الفروع ومقارنة تاريخها، وأُنجز فحص محتوى لعينة من العائلات ذات الأولوية؛ ولم يُستكمل بعد manifest الأرشيفات أو تدقيق جميع ملفات الفروع أو اعتماد مرجع موحد لكل مجال.


## 11. جرد ملفات الأرشيف ببصمات Git Blob — تحديث 2026-12-15

تم استخراج Git tree recursively دون تعديل أي ملف، من commit الفرع `migration/consolidate-repositories-20261120` ذي الشجرة `ee4cc4190648c359e12653b6e5cdc7f3be8c794b`. الشجرة غير مبتورة بحسب استجابة GitHub.

### أحجام المسارات الأرشيفية
| المسار | ملفات blobs | الحجم الإجمالي |
|---|---:|---:|
| `legacy-imports/qabs-hyphen/main` | 118 | 5,022,596 bytes |
| `legacy-imports/hyphenated-qabs1-store/main` | 64 | 4,211,539 bytes |
| `legacy-imports/qabs-minimal/main` | 1 | 329 bytes |
| `legacy-imports/yellowstor-qabs1-store/main` | 5 | 2,815 bytes |

### مقارنة المسارات النسبية وBlob SHA
| المقارنة | المسارات المشتركة | SHA متطابق | SHA مختلف | ملفات حصرية للأول | ملفات حصرية للثاني |
|---|---:|---:|---:|---:|---:|
| qabs-hyphen ↔ hyphenated-qabs1-store | 63 | 41 | 22 | 55 | 1 |
| qabs-hyphen ↔ qabs-minimal | 1 | 0 | 1 | 117 | 0 |
| qabs-hyphen ↔ yellowstor-qabs1-store | 1 | 0 | 1 | 117 | 4 |
| hyphenated-qabs1-store ↔ qabs-minimal | 1 | 0 | 1 | 63 | 0 |
| hyphenated-qabs1-store ↔ yellowstor-qabs1-store | 1 | 0 | 1 | 63 | 4 |
| qabs-minimal ↔ yellowstor-qabs1-store | 1 | 0 | 1 | 0 | 4 |

**الاستنتاج:** الأرشيفان `qabs-hyphen/main` و`hyphenated-qabs1-store/main` يشتركان في 63 مساراً نسبياً، لكن 41 ملفاً فقط متطابق Blob SHA، و22 ملفاً مختلفاً؛ لذلك فهما ليسا نسختين متطابقتين بالكامل. لكل منهما محتوى حصري أيضاً. هذا أدق من الاستنتاج السابق المستند إلى ملف واحد.

ظهر 40 مجموعة SHA متكررة داخل ملفات هذه المسارات الأرشيفية الأربعة؛ هذا عدد مجموعات البصمات المتكررة وليس عدد الملفات المكررة، ولا يعني أن كل مجموعة تمثل نسخة مشروع كاملة.

### حدود النتيجة
- هذه المقارنة تغطي المسارات الأربعة المحددة داخل شجرة commit المذكور فقط، ولا تشمل تلقائياً كل فروع المستودع أو كل أرشيفاته التاريخية.
- المسار `legacy-imports/repositories/qwer/main` غير موجود ضمن الشجرة التي فُحصت في هذا commit؛ لذلك لا نضمّنه في إحصاءات هذا manifest. لا يعني ذلك أنه غير موجود في كل refs الأخرى.
- Git Blob SHA أداة مقارنة محتوى Git، وليس بديلاً عن فحص سلوك الكود أو التبعيات أو تاريخ المصدر.
- لم يتم حذف أو نقل أو تعديل أي ملف، ولم تُطبق أي migration.

**الحالة:** أُنجز manifest بنيوي/بصمات للمسارات الأربعة المحددة؛ ما زال جرد بقية جذور `legacy-imports` وبقية الفروع مطلوباً. المرحلة الثانية ما زالت غير مكتملة.


## 12. استكمال جرد الأرشيفات ومقارنة بصماتها — تحديث 2026-12-15

### نطاق الفحص وطريقة القياس
- استُخرج Git recursive tree للمرجع `migration/consolidate-repositories-20261120` عند Tree SHA `ee4cc4190648c359e12653b6e5cdc7f3be8c794b`، وكانت `truncated=false` وعدد الإدخالات 302.
- استُخرج Git recursive tree لخط الأساس `main` عند commit `d6872add10f81e9dad8a8793039a16774f57dbd8`، وكانت `truncated=false` وعدد الإدخالات 798.
- احتُسبت ملفات كل جذر بحسب المسار النسبي وBlob SHA والحجم. المقارنة تثبت تطابق محتوى الملفات المشتركة فقط؛ لا تثبت تطابق السلوك أو التبعيات أو تاريخ Git الأصلي.

### الأرشيفات في شجرة migration/consolidate-repositories
| الجذر | ملفات | الحجم بالبايت |
|---|---:|---:|
| `legacy-imports/qabs-hyphen/main` | 118 | 5,022,596 |
| `legacy-imports/hyphenated-qabs1-store/main` | 64 | 4,211,539 |
| `legacy-imports/qabs-minimal/main` | 1 | 329 |
| `legacy-imports/yellowstor-qabs1-store/main` | 5 | 2,815 |

### مقارنة جذور الأرشيفات داخل main
| الأرشيف A | الأرشيف B | مشتركة المسار | SHA متطابق | SHA مختلف | خاصة بـA | خاصة بـB |
|---|---|---:|---:|---:|---:|---:|
| qabs-hyphen | repositories/qwer/main | 49 | 24 | 25 | 69 | 14 |
| hyphenated-qabs1-store | repositories/qwer/main | 48 | 29 | 19 | 16 | 15 |
| qabs-minimal | repositories/qwer/main | 1 | 0 | 1 | 0 | 62 |
| yellowstor-qabs1-store | repositories/qwer/main | 1 | 0 | 1 | 4 | 62 |
| qabs-hyphen | reviewed-source/YELLOWSTORL12-QABS-UNIFIED | 0 | 0 | 0 | 118 | 36 |
| hyphenated-qabs1-store | reviewed-source/YELLOWSTORL12-QABS-UNIFIED | 0 | 0 | 0 | 64 | 36 |

المسارات `reviewed-source/velouraa12-design-QABS-` و`reviewed-source/velouraa12-design-qabs-unified-dashboard-template` تحتويان ملفين لكل جذر، ولا يوجد تطابق في المسارات النسبية مع جذري qabs-hyphen أو hyphenated. أما `legacy-imports/public/QABS-/branches/chore-qabs-123-unified-completion` ففيه 4 ملفات؛ عند المقارنة مع qabs-hyphen يوجد مساران مشتركان وكلاهما مختلف البصمة، ومع hyphenated النتيجة نفسها.

### مقارنة مصدر الواجهة الحالي
مقارنة `src/` في main (29 ملفاً) مع مجلدات `src/` المؤرشفة:
| المصدر | ملفات المصدر | ملفات الأرشيف | مسارات مشتركة | SHA متطابق | SHA مختلف |
|---|---:|---:|---:|---:|---:|
| qabs-hyphen | 29 | 72 | 24 | 5 | 19 |
| hyphenated-qabs1-store | 29 | 28 | 24 | 6 | 18 |
| repositories/qwer | 29 | 25 | 24 | 6 | 18 |

- لا توجد مطابقة كاملة بين `src/` الحالي وأي من هذه الأرشيفات.
- جذر qabs-hyphen يحتوي 48 ملفاً إضافياً في مسارات غير موجودة في المصدر الحالي، ونسخة hyphenated فيها 4 ملفات إضافية؛ أما qwer ففيه ملف إضافي واحد.
- لم يُقارن مجلد `src/` مع الجذور التي لا تحتوي مجلد src، لذلك لا تُستنتج منها مطابقة أو غياب مشروع كامل.

### الاستنتاج والحدود
1. ثبت وجود تداخل محتوى ملحوظ بين qabs-hyphen وhyphenated وqwer، لكنه ليس تطابقاً كاملاً؛ لكل منها ملفات متباينة أو إضافية.
2. ثبت أن 24 مساراً من src الحالي لها نظائر في qabs-hyphen وhyphenated وqwer، لكن المتطابق منها بالبصمة 5 و6 و6 فقط على الترتيب.
3. لا يجوز حذف أو دمج أو استبدال أي أرشيف بناءً على هذه النتائج؛ يلزم فحص الفروق الوظيفية والتبعيات وتاريخ المصدر قبل قرار العزل.
4. لا يشمل هذا التحديث كل محتويات كل ref من refs الـ302 ولا جميع فروع Git الخارجية؛ نطاقه الأشجار والجذور المذكورة أعلاه فقط.
5. بقيت النسخ القديمة دون تعديل أو حذف، ولم تُنفذ أي migrations أو عمليات نشر.

**حالة المرحلة الثانية:** توسّع الجرد وأصبح يتضمن بصمات عدة أرشيفات ومقارنة src الحالي، لكنه لا يزال غير مكتمل من ناحية مراجعة محتوى جميع الفروع والأرشيفات؛ لا انتقال للمرحلة الثالثة حتى إغلاق هذه الفجوات ومراجعة التقرير.


## 13. مراجعة بنية مخططات الأرشيف وCI للطلبات المفتوحة — تحديث 2026-12-15

### مقارنة قواعد البيانات والاعتماديات في الأرشيفات
تم فحص ملفات `package.json` ومخططات SQL وإعدادات Wrangler في جذور الأرشيف الموجودة داخل `main`:

| الجذر | الملفات | الحجم بالبايت | package.json | SQL | Wrangler |
|---|---:|---:|---:|---:|---:|
| `legacy-imports/qabs-hyphen/main` | 118 | 5,022,596 | 1 | 3 | 1 |
| `legacy-imports/hyphenated-qabs1-store/main` | 64 | 4,211,539 | 1 | 1 | 0 |
| `legacy-imports/qabs-minimal/main` | 1 | 329 | 0 | 0 | 0 |
| `legacy-imports/yellowstor-qabs1-store/main` | 5 | 2,815 | 0 | 0 | 0 |
| `legacy-imports/repositories/qwer/main` | 63 | 3,879,672 | 1 | 1 | 1 |
| `legacy-imports/reviewed-source/YELLOWSTORL12-QABS-UNIFIED` | 36 | 124,049 | 0 | 0 | 0 |
| `legacy-imports/reviewed-source/velouraa12-design-QABS-` | 2 | 9,905 | 0 | 0 | 0 |
| `legacy-imports/reviewed-source/velouraa12-design-qabs-unified-dashboard-template` | 2 | 8,232 | 0 | 0 | 0 |
| `legacy-imports/public/QABS-/branches/chore-qabs-123-unified-completion` | 4 | 128,723 | 0 | 0 | 0 |

ملاحظات تقنية:
- `qabs-hyphen` و`hyphenated-qabs1-store` يشتركان في `DATABASE_SCHEMA.sql` ببصمة Git واحدة (SHA `13a9e8bd12e0625df9ac66d1b2a79254af55dc95`). لكن package manifests مختلفان، كما أن `qabs-hyphen` يضيف `CLOUDFLARE_D1_SCHEMA.sql` (403 سطراً) و`DATABASE_MIGRATION_V2.sql` (275 سطراً).
- مخطط `CLOUDFLARE_D1_SCHEMA.sql` في qabs-hyphen يتضمن جداول tenants/users/sessions وبيانات المتاجر والطلبات والفوترة والدعم والإشعارات والرصيد، مع مفاتيح tenant في عدد من الجداول. هذا يختلف في الشكل عن `main/migrations/0001_qabs_core.sql` الذي يبدأ بمستخدمين وجلسات وأدوار ومتاجر وطلبات وفواتير وسجل تدقيق دون أن يكون نفس مخطط الأرشيف.
- `repositories/qwer/main/DATABASE_SCHEMA.sql` يبدأ بنسخة من مخطط الأعمال المشترك لكنه يضيف جداول account tickets وMFA وسلة/مسودات مشتري وتنبيهات؛ الملف أطول من `DATABASE_SCHEMA.sql` المشترك.
- manifests الأرشيفية الثلاثة تعرض React/Vite وExpress، لكن أوامر التشغيل والاختبارات مختلفة: الجذر الحالي يستخدم `node --test tests/*.test.mjs`، بينما qabs-hyphen يعتمد `tsx --test tests/*.test.ts` ويشغل `tsx server.ts`، وqwer يحدد اختباراً TypeScript واحداً.
- إعداد Wrangler داخل `legacy-imports/qabs-hyphen/main` يعرض Pages output، وتوجد إعدادات D1/R2 معلّقة كتعليقات. إعداد `repositories/qwer/main/public/wrangler.toml` يذكر أسماء bindings وقواعد بيانات ونطاقات تخزين/خدمات تاريخية. هذه نصوص أرشيفية وليست دليلاً على أن الموارد متاحة أو مربوطة أو نشطة؛ لا تستخدمها للنشر ولا تُعاملها كبيانات اعتماد.
- لم تُشغّل migrations على أي قاعدة بيانات حقيقية أو معزولة في هذا التحديث؛ تمت مراجعة النصوص والبصمات فقط.

### تحديث التحقق من PR التدقيق #266
- HEAD الحالي: `cd6b53dddc31e096dd4a31091c1dba5555474c21`.
- GitHub Actions run `49439762314` / #1929 انتهى `completed/success`.
- نجحت خطوات TypeScript & lint، الاختبارات الآلية، build، وفحص أنماط الأسرار الأساسي ضمن `src` فقط.
- PR #266 لا يزال مفتوحاً ومسودة وغير مدمج؛ نجاح CI لا يعني اكتمال المرحلة الثانية، ولا يبرر دمجه قبل استكمال معايير Issue #265.

### تحديث PR إصلاح صلاحيات المتاجر والمدفوعات #269 (مرتبط بـPR #230)
- PR #269 مفتوح ومسودة، وفرعه `fix/pr230-payment-tenant-guards-20261215` يستهدف فرع المعاينة `fix/preview-auth-store-schema-compat-20261204`، وليس `main`. وهو PR متدرج/stacked مرتبط بالعمل الأوسع في #230.
- HEAD الحالي: `d4faf2e2dcc69f3828fade681356edfa43999688`.
- GitHub Actions run `49439832385` / #198 انتهى `completed/success` على HEAD الحالي. نجحت TypeScript validation والاختبارات وbuild والتحقق من SQL الخاص بمهاجرات المعاينة باستخدام قيود SQLite.
- التغييرات الظاهرة تعالج صلاحيات إدارة أعضاء المتجر، تمنع تجاوز عزل المتجر عبر دور عام في مسار المالية، وتتحقق من توافق استعلام الفاتورة مع أعمدة المخطط القديم.
- لا يُعد نجاح CI مراجعة أمنية كاملة أو دليلاً على تكامل دفع حي أو نشر. لم تُغيّر قاعدة بيانات أو إعدادات إنتاج.
- PR #230 ما زال مفتوحاً ومسودة، ويستهدف `main` مباشرة، وحالة mergeable الحالية `false`. لم يتم دمجه أو تعديل قاعدته.

### حدود المرحلة الثانية بعد هذا التحديث
- اكتمل تعداد الفروع ومقارنة تاريخها، واستُخرجت بصمات ومقارنات لعدة جذور أرشيفية، وفُحصت عينات مخططات SQL وpackage manifests وإعدادات Wrangler.
- ما زال غير مكتمل: مراجعة محتوى جميع ملفات جميع الفروع، فحص كل migrations في بيئة SQLite/D1 معزولة، تحديد مصدر الحقيقة الفعلي لكل خدمة وقاعدة بيانات، والتحقق التشغيلي من موارد Cloudflare.
- لا تزال النسخ القديمة دون تعديل أو حذف. لا توجد موافقة هنا على تنفيذ عزل فعلي أو دمج أو نشر أو تطبيق migrations.
