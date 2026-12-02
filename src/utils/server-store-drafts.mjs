/** @typedef {import('../types/index.ts').StoreInstance} StoreInstance */

const LIFECYCLE = {
  draft: { status: 'draft', approvalStatus: 'draft' },
  submitted: { status: 'pending_approval', approvalStatus: 'pending_review' },
  approved: { status: 'draft', approvalStatus: 'approved_published' },
  published: { status: 'draft', approvalStatus: 'approved_published' },
  changes_requested: { status: 'draft', approvalStatus: 'changes_requested' },
  rejected: { status: 'suspended', approvalStatus: 'rejected' },
  suspended: { status: 'suspended', approvalStatus: 'rejected' }
};

function dateOnly(value) {
  if (typeof value !== 'string') return new Date().toISOString().slice(0, 10);
  const timestamp = Date.parse(value);
  return Number.isFinite(timestamp) ? new Date(timestamp).toISOString().slice(0, 10) : new Date().toISOString().slice(0, 10);
}

export function createDraftSlug(name, id) {
  const base = String(name || '').normalize('NFKD')
    .replace(/[\\u0300-\\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 45) || 'store';
  const suffix = String(id || '').replace(/[^a-z0-9]/gi, '').toLowerCase().slice(0, 8) || 'draft';
  return `${base}-${suffix}`.slice(0, 63);
}

/**
 * Build the authenticated user's store list exclusively from server-owned records.
 * Local template/design choices are intentionally not inferred as persisted fields.
 * @param {unknown} rows
 * @param {{id?: string, email?: string, displayName?: string, display_name?: string}} profile
 * @returns {StoreInstance[]}
 */
export function mapServerStoreDrafts(rows, profile) {
  if (!Array.isArray(rows) || typeof profile?.id !== 'string' || !profile.id || typeof profile?.email !== 'string' || !profile.email) return [];
  const ownerEmail = profile.email.trim().toLowerCase();
  const ownerName = String(profile.displayName || profile.display_name || ownerEmail.split('@')[0] || 'QABS User').trim();

  return rows.flatMap(row => {
    if (!row || typeof row !== 'object') return [];
    const id = typeof row.id === 'string' ? row.id.trim() : '';
    const name = typeof row.name === 'string' ? row.name.trim() : '';
    const suppliedSlug = typeof row.slug === 'string' ? row.slug.trim().toLowerCase() : '';
    if (!id || name.length < 2 || name.length > 100) return [];
    const slug = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(suppliedSlug)
      ? suppliedSlug
      : createDraftSlug(name, id);
    const lifecycle = LIFECYCLE[String(row.status || '')] || LIFECYCLE.draft;
    const templateKey = String(row.template_key || '');
    const selectedTemplate = templateKey === 'qabs-fashion'
      ? { templateId: 'tpl_minimal_fashion', theme: 'minimal_white' }
      : { templateId: 'tpl_aqua_modern', theme: 'aqua_petrol' };
    return [{
      id,
      ownerId: profile.id,
      ownerName,
      ownerEmail,
      name,
      activityAr: '',
      activityEn: '',
      country: '',
      defaultLanguage: 'ar',
      subdomain: `${slug}.qabs1.store`,
      currency: 'SAR',
      theme: selectedTemplate.theme,
      templateId: selectedTemplate.templateId,
      productsCount: 0,
      ordersCount: 0,
      totalRevenue: 0,
      status: lifecycle.status,
      approvalStatus: lifecycle.approvalStatus,
      adminFeedback: typeof row.review_note === 'string' ? row.review_note : undefined,
      paymentConnected: false,
      paymentApprovalStatus: 'unconfigured',
      gatewayType: 'Stripe',
      domainStatus: 'none',
      domainVerified: false,
      createdAt: dateOnly(row.created_at),
      sections: [],
      designVersions: []
    }];
  });
}
