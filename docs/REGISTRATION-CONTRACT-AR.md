# عقد تسجيل حساب QABS والملف الشخصي

**الحالة:** عقد API منفذ مبدئياً في Worker القالب، مع بوابات إطلاق مفتوحة.

## طلب التسجيل

```json
{
  "email": "customer@example.test",
  "password": "<provided-by-user>",
  "displayName": "اسم العميل",
  "businessName": null,
  "businessType": "individual"
}
```

- `email`: يُقصّ ويحوّل إلى أحرف صغيرة ويُتحقق من صيغته على الخادم.
- `password`: لا يُسجل في السجلات؛ يخزن الخادم PBKDF2-SHA256 hash مع salt عشوائي.
- `displayName`: مطلوب، بطول 2–100 حرف.
- `businessName`: اختياري؛ `null` أو نص حتى 120 حرفاً.
- `businessType`: يقبل الخادم حالياً `individual` فقط.
- لا يقبل التسجيل حقول role أو user_id من العميل؛ الدور الافتراضي `customer` يمنحه الخادم.

## الاستجابة والجلسة

Worker القالب ينشئ المستخدم والعضوية في دور customer وسجل التدقيق ضمن `DB.batch`، ثم ينشئ جلسة عشوائية ويخزن hash رمز الجلسة فقط. Cookie هي Secure وHttpOnly وSameSite=Lax وبدون Domain. بعد التسجيل يطلب العميل `GET /studio/api/me`، الذي يعيد `id` و`email` و`role` المحدد خادمياً و`displayName` و`businessName` وCSRF token. لا يعيد Worker password hash أو session token الخام.

## المسارات المنفذة في القالب

| المسار | الحالة |
|---|---|
| `POST /studio/api/auth/register` | تحقق مدخلات، rate limit، حفظ مستخدم/دور/تدقيق، ثم إنشاء جلسة |
| `POST /studio/api/auth/login` | تحقق كلمة المرور وإنشاء جلسة |
| `GET /studio/api/me` | قراءة الملف الشخصي من جلسة موثوقة |
| `POST /studio/api/auth/logout` | يتطلب Origin مسموحاً وCSRF token عند وجود جلسة |
| `POST /studio/api/auth/password/forgot` | غير مفعّل؛ يعيد 503 |
| `POST /studio/api/auth/password/reset` | غير مفعّل؛ يعيد 503 |

## شروط القبول المتبقية

1. تنفيذ تحقق البريد قبل فتح التسجيل العام؛ التسجيل الحالي ينشئ الحساب بحالة active دون تحقق.
2. تنفيذ استعادة كلمة المرور برمز أحادي الاستخدام وإبطال الجلسات بعد التغيير.
3. اختبار D1 فعلياً على قاعدة محلية/معزولة، بما في ذلك rollback والتكرار والقيود.
4. إثبات بقاء الاسم واسم النشاط بعد الخروج والدخول من جلسة جديدة.
5. رفض البريد المكرر برسالة عامة لا تكشف وجود حساب.
6. اختبارات سلبية تثبت عدم قدرة العميل على تعيين نفسه owner/admin أو تغيير user_id.
7. اختبارات CSRF وOrigin وrate limit وانتهاء الجلسة وإبطالها.
8. اختبار واجهة E2E على معاينة معزولة بحسابات اصطناعية.

## حدود الإثبات

وجود Worker في Git لا يعني أنه منشور أو مربوط بقاعدة D1. نجح CI الأساسي على commit `f18c1136522821f8b65d20f89764d42666dea07b`، لكن ذلك لا يثبت تشغيل D1 أو إرسال البريد أو جاهزية التسجيل العام. لا تُعلن المصادقة جاهزة للإنتاج قبل إغلاق بوابات `docs/RELEASE-GATES-AR.md`.
