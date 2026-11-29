const UUID = /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;

export function buildWorkspaceStorePayload(input) {
  const workspaceId = String(input?.workspaceId || '');
  const attemptId = String(input?.attemptId || '');
  const name = String(input?.name || '').trim();
  const activity = String(input?.activity || '').trim();
  const country = String(input?.country || '').trim().toUpperCase() === 'UK'
    ? 'GB'
    : String(input?.country || '').trim().toUpperCase();
  const currency = String(input?.currency || '').trim().toUpperCase();
  const templateKey = String(input?.templateKey || '').trim();
  const timeZone = String(input?.timeZone || 'UTC').trim();

  if (!UUID.test(workspaceId)) throw new Error('workspace_id_required');
  if (!UUID.test(attemptId)) throw new Error('attempt_id_required');
  if (name.length < 2 || name.length > 120) throw new Error('invalid_store_name');
  if (!activity || activity.length > 1000) throw new Error('invalid_store_activity');
  if (!/^[A-Z]{2}$/.test(country)) throw new Error('invalid_store_country');
  if (!/^[A-Z]{3}$/.test(currency)) throw new Error('invalid_store_currency');
  if (!templateKey) throw new Error('invalid_store_template');
  if (!timeZone || timeZone.length > 80) throw new Error('invalid_time_zone');

  const digital = /digital|software|license|برمجيات|رقمي/i.test(activity);
  return {
    workspace_id: workspaceId,
    attempt_id: attemptId,
    name,
    description: activity,
    template_key: templateKey,
    store_setup: {
      kind: digital ? 'digital' : 'physical',
      // The current server schema stores one default language; "both" uses Arabic as primary.
      language: input.defaultLanguage === 'en' ? 'en' : 'ar',
      country,
      currency,
      time_zone: timeZone
    }
  };
}

export function mapWorkspaceStoreToInstance(record, user) {
  const setup = record?.store_setup || {};
  const description = String(record?.description || '');
  const language = setup.language === 'en' ? 'en' : 'ar';
  return {
    id: String(record?.id || ''),
    ownerId: String(user?.id || ''),
    ownerName: String(user?.name || ''),
    ownerEmail: String(user?.email || ''),
    name: String(record?.name || 'QABS Store Draft'),
    activityAr: description,
    activityEn: 'Store setup draft',
    country: String(setup.country || ''),
    defaultLang: language,
    defaultLanguage: language,
    subdomain: '',
    currency: String(setup.currency || 'USD'),
    theme: 'gold_executive',
    templateId: String(record?.template_key || ''),
    editorUrl: typeof record?.editor_url === 'string' && record.editor_url.startsWith('/studio/storefront-editor/') ? record.editor_url : null,
    primaryColor: '#14243E',
    accentColor: '#D5B46B',
    fontFamily: 'Cairo',
    productsCount: 0,
    ordersCount: 0,
    totalRevenue: 0,
    status: 'draft',
    approvalStatus: 'draft',
    paymentConnected: false,
    paymentApprovalStatus: 'unconfigured',
    gatewayType: 'Tap',
    customDomain: undefined,
    taxRate: undefined,
    adminFeedback: undefined,
    domainStatus: 'none',
    domainVerified: false,
    createdAt: String(record?.created_at || '').slice(0, 10) || '—'
  };
}
