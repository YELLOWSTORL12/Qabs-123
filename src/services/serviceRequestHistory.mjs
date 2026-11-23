// A deliberately narrow client-facing projection; the API remains the authorization boundary.
export const serviceEventLabels = Object.freeze({
  draft_created: ['إنشاء المسودة', 'Draft created'], formation_linked: ['ربط طلب التأسيس', 'Formation request linked'],
  draft_saved: ['حفظ تعديل الطلب', 'Request changes saved'], submitted: ['إرسال للمراجعة', 'Submitted for review'],
  status_changed: ['تحديث حالة الطلب', 'Status updated'], quote_issued: ['إصدار عرض سعر', 'Quote issued'],
  quote_accepted: ['اعتماد عرض السعر', 'Quote accepted'], delivered: ['تسجيل التسليم', 'Delivery recorded'],
  delivery_accepted: ['اعتماد التسليم', 'Delivery accepted'], revision_requested: ['طلب تعديل', 'Revision requested'],
});
export function visibleServiceEvents(events) {
  if (!Array.isArray(events)) return [];
  return events.filter(e => e && Object.hasOwn(serviceEventLabels, e.kind)).map(e => ({
    kind: e.kind,
    created_at: typeof e.created_at === 'string' ? e.created_at : '',
    detail: ['status_changed', 'revision_requested'].includes(e.kind) && typeof e.detail === 'string' ? e.detail : '',
  }));
}
