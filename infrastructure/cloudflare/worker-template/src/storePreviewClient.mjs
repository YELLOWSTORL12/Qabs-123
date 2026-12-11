import { storePreviewDraft } from './storePreviewPayload.mjs';

/** Must run on the authenticated portal origin. Never supplies owner or price fields. */
export async function submitStorePreviewDraft(form, fetcher = globalThis.fetch) {
  const draft = storePreviewDraft(form);
  let sessionResponse;
  try {
    sessionResponse = await fetcher('/studio/api/me', { method: 'GET', credentials: 'same-origin', cache: 'no-store', redirect: 'error', headers: { Accept: 'application/json' } });
  } catch { throw new Error('session_unavailable'); }
  if (sessionResponse.status === 401) throw new Error('authentication_required');
  if (!sessionResponse.ok) throw new Error('session_unavailable');
  let session;
  try { session = await sessionResponse.json(); } catch { throw new Error('session_unavailable'); }
  if (typeof session?.csrfToken !== 'string' || !/^[A-Za-z0-9_-]{32}$/.test(session.csrfToken)) throw new Error('session_unavailable');
  let response;
  try {
    response = await fetcher('/studio/api/services/requests', {
      method: 'POST', credentials: 'same-origin', cache: 'no-store', redirect: 'error',
      headers: { Accept: 'application/json', 'Content-Type': 'application/json', 'X-CSRF-Token': session.csrfToken },
      body: JSON.stringify(draft),
    });
  } catch { throw new Error('submission_outcome_unknown'); }
  if (response.status === 401) throw new Error('authentication_required');
  if (response.status >= 500) throw new Error('submission_outcome_unknown');
  if (!response.ok) throw new Error('submission_rejected');
  let data;
  try { data = await response.json(); } catch { throw new Error('submission_outcome_unknown'); }
  if (typeof data?.request?.id !== 'string' || !data.request.id || data.request.status !== 'draft') throw new Error('submission_outcome_unknown');
  return { requestId: data.request.id, status: 'draft' };
}
