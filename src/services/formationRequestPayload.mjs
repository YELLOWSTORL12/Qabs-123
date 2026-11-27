const MAX_COMPANY_NAME_LENGTH = 160;
const MAX_ACTIVITY_LENGTH = 1500;

const clean = value => (typeof value === 'string' ? value : '').replace(/\s+/g, ' ').trim();

export function buildFormationServiceRequest({
  companyName,
  stateCode,
  businessActivity,
  packageName,
  addonNames = [],
  language = 'en',
  attemptId
}) {
  const company = clean(companyName);
  const state = clean(stateCode).toUpperCase();
  const activity = clean(businessActivity);
  const requestedPackage = clean(packageName);
  const requestedAddons = Array.isArray(addonNames)
    ? addonNames.map(clean).filter(Boolean)
    : [];
  const idempotencyKey = clean(attemptId);

  if (!company) throw new Error('company_name_required');
  if (company.length > MAX_COMPANY_NAME_LENGTH) throw new Error('company_name_too_long');
  if (!/^[A-Z]{2}$/.test(state)) throw new Error('state_code_invalid');
  if (!activity) throw new Error('business_activity_required');
  if (!requestedPackage) throw new Error('package_required');
  if (!idempotencyKey) throw new Error('attempt_id_required');

  const isArabic = language === 'ar';
  const activityDetails = isArabic
    ? [
        `النشاط التجاري: ${activity}`,
        `الباقة المطلوبة: ${requestedPackage}`,
        `الإضافات المطلوبة: ${requestedAddons.length ? requestedAddons.join('، ') : 'لا توجد'}`,
        'نوع الكيان: LLC',
        'طلب معاينة فقط: مسودة للمراجعة؛ لا يتم تقديم ملف حكومي أو تعيين وكيل مسجل أو تنفيذ طلب EIN أو تحصيل رسوم.'
      ].join('\n')
    : [
        `Business activity: ${activity}`,
        `Requested package: ${requestedPackage}`,
        `Requested add-ons: ${requestedAddons.length ? requestedAddons.join(', ') : 'None'}`,
        'Entity type: LLC',
        'Preview only: review draft; no government filing, registered-agent appointment, EIN submission, or payment is initiated.'
      ].join('\n');

  if (activityDetails.length > MAX_ACTIVITY_LENGTH) {
    throw new Error('activity_details_too_long');
  }

  return {
    service: 'formation',
    title: isArabic ? 'طلب تأسيس شركة LLC' : 'US LLC formation request',
    payload: {
      company_name: company,
      state,
      activity: activityDetails
    },
    attempt_id: idempotencyKey
  };
}
