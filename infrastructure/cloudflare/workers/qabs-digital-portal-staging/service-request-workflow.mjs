/** Local-only, storage/provider-agnostic QABS service-request workflow. Not wired to deployed routes. */
export const SERVICE_REVIEW_PERMISSION = 'service_requests:review';
export const SERVICE_READ_ALL_PERMISSION = 'service_requests:read_all';
export const NON_STORE_SERVICE_KEYS = Object.freeze([
  'formation','compliance','payments','branding','websites','marketing','consulting','automation',
  'us_c_corp','uk_ltd','ein','registered_agent','operating_agreement','annual_report',
  'registered_agent_renewal','good_standing','name_reservation','certified_copies',
  'expedited_filing','foreign_qualification','formation_documents'
]);
const clone = value => structuredClone(value);
const requireText = (value, name) => {
  if (typeof value !== 'string' || !value.trim()) throw new Error(`invalid_${name}`);
  return value.trim();
};
export function nonStoreCatalog(catalog) {
  if (!Array.isArray(catalog)) throw new Error('invalid_catalog');
  return catalog.filter(item => item && typeof item.key === 'string' && item.key !== 'stores');
}
export function createLocalServiceWorkflow({ now = () => new Date().toISOString(), id = () => crypto.randomUUID() } = {}) {
  const requests = new Map();
  const events = new Map();
  const actorCan = (actor, permission) => Array.isArray(actor?.permissions) && actor.permissions.includes(permission);
  const getStored = requestId => {
    const request = requests.get(requestId);
    if (!request) throw new Error('request_not_found');
    return request;
  };
  const appendEvent = (requestId, actorId, type, detail = {}) => {
    const list = events.get(requestId) || [];
    list.push({ actorId, type, detail: clone(detail), at: now() });
    events.set(requestId, list);
  };
  const visibleTo = (request, actor) => request.ownerId === actor?.id || actorCan(actor, SERVICE_READ_ALL_PERMISSION);
  return Object.freeze({
    createDraft({ ownerId, serviceKey, title, payload }) {
      requireText(ownerId, 'owner'); requireText(serviceKey, 'service');
      if (serviceKey === 'stores' || !NON_STORE_SERVICE_KEYS.includes(serviceKey)) throw new Error('service_not_in_phase1_scope');
      const requestId = id();
      const request = { id: requestId, ownerId, serviceKey, title: requireText(title, 'title'), payload: clone(payload ?? {}), status: 'draft', revision: 1, createdAt: now(), updatedAt: now() };
      requests.set(requestId, request); appendEvent(requestId, ownerId, 'draft_created');
      return clone(request);
    },
    saveDraft(requestId, actor, payload, title) {
      const request = getStored(requestId);
      if (request.ownerId !== actor?.id) throw new Error('owner_required');
      if (!['draft','needs_information'].includes(request.status)) throw new Error('request_locked');
      request.payload = clone(payload ?? request.payload);
      if (title !== undefined) request.title = requireText(title, 'title');
      request.revision += 1; request.updatedAt = now();
      appendEvent(requestId, actor.id, 'draft_saved', { revision: request.revision });
      return clone(request);
    },
    submit(requestId, actor) {
      const request = getStored(requestId);
      if (request.ownerId !== actor?.id) throw new Error('owner_required');
      if (!['draft','needs_information'].includes(request.status)) throw new Error('invalid_transition');
      request.status = 'under_review'; request.revision += 1; request.updatedAt = now();
      appendEvent(requestId, actor.id, 'submitted', { revision: request.revision });
      return clone(request);
    },
    decide(requestId, actor, decision, note = '') {
      const request = getStored(requestId);
      if (!actorCan(actor, SERVICE_REVIEW_PERMISSION)) throw new Error('review_permission_required');
      if (request.status !== 'under_review') throw new Error('invalid_transition');
      const next = { approve: 'approved', reject: 'rejected', request_information: 'needs_information' }[decision];
      if (!next) throw new Error('invalid_decision');
      request.status = next; request.revision += 1; request.updatedAt = now();
      appendEvent(requestId, actor.id, 'decision_recorded', { decision, status: next, note: String(note).slice(0,2000) });
      return clone(request);
    },
    getRequest(requestId, actor) {
      const request = getStored(requestId);
      if (!visibleTo(request, actor)) throw new Error('request_not_found');
      return clone(request);
    },
    listCustomerRequests(actor) {
      if (!actor?.id) throw new Error('authentication_required');
      return [...requests.values()].filter(request => request.ownerId === actor.id).map(clone);
    },
    getEvents(requestId, actor) {
      const request = getStored(requestId);
      if (!visibleTo(request, actor)) throw new Error('request_not_found');
      return clone(events.get(requestId) || []);
    }
  });
}
