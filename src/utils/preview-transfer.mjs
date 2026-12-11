import { storePreviewDraft } from '../../infrastructure/cloudflare/worker-template/src/storePreviewPayload.mjs';

export const INTRO_ORIGIN = 'https://qabs-stores-intro-preview-20261210.httpsstagingqabs1store.workers.dev';
export const PORTAL_ORIGIN = 'https://qabs-portal-ui-preview-20261204.httpsstagingqabs1store.workers.dev';
export const READY = 'qabs.preview.import.ready.v1';
export const DRAFT = 'qabs.preview.import.draft.v1';
const keys = ['name','description','designNotes','country','kind','design','domain','currency','products','sources','payment','shipping'];
const lists = new Set(['products','sources','payment','shipping']);

export function serializePreviewDraft(form) {
  return storePreviewDraft(form).payload;
}

export function receivePreviewDraft(event, expectedSource) {
  if (!expectedSource || event.origin !== INTRO_ORIGIN || event.source !== expectedSource) return null;
  const msg = event.data;
  if (!msg || typeof msg !== 'object' || Array.isArray(msg) || Object.keys(msg).length !== 2 || msg.type !== DRAFT || !msg.payload || typeof msg.payload !== 'object' || Array.isArray(msg.payload)) return null;
  const payload = msg.payload;
  if (Object.keys(payload).length !== keys.length + 1 || payload.schemaVersion !== 1 || !keys.every(k => Object.hasOwn(payload,k))) return null;
  const form = new FormData();
  for (const key of keys) {
    const value = payload[key];
    if (lists.has(key)) {
      if (!Array.isArray(value) || value.some(v => typeof v !== 'string')) return null;
      for (const item of value) form.append(key,item);
    } else {
      if (value !== null && typeof value !== 'string') return null;
      if (value !== null) form.append(key,value);
    }
  }
  try { return serializePreviewDraft(form); } catch { return null; }
}

export function isPreviewReady(event, expectedSource) {
  return !!expectedSource && event.origin === PORTAL_ORIGIN && event.source === expectedSource && !!event.data && typeof event.data === 'object' && Object.keys(event.data).length === 1 && event.data.type === READY;
}
