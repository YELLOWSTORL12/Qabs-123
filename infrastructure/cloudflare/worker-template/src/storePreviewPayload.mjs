// Converts the current visual preview fields to a request draft; it does not save or authorize anything.
const singleOptions = {
  kind: ['متجر إلكتروني', 'موقع تعريفي', 'متجر وموقع', 'موقع إعلاني'],
  design: ['قالب جاهز', 'إنشاء بالذكاء الاصطناعي', 'رفع قالب', 'أختار لاحقًا'],
  domain: ['لدي نطاق', 'أحتاج نطاقًا', 'نطاق فرعي', 'لاحقًا'],
  currency: ['SAR', 'USD', 'AED', 'YER'],
};
const multipleOptions = {
  products: ['منتجات ملموسة', 'منتجات رقمية', 'دروبشيبنغ', 'خدمات'],
  sources: ['Alibaba', '1688', 'SHEIN', 'إضافة يدوية'],
  payment: ['بوابة قبس', 'محفظة قبس', 'بوابة دفع أخرى', 'أقرر لاحقًا'],
  shipping: ['DHL', 'Aramex', 'FedEx', 'شركة أخرى'],
};
const textLimits = { name: 100, description: 1200, designNotes: 1200, country: 100 };
const knownFields = new Set([...Object.keys(singleOptions), ...Object.keys(multipleOptions), ...Object.keys(textLimits)]);

/** Draft data only: pricing, authentication, account ownership and activation remain server responsibilities. */
export function storePreviewDraft(form) {
  if (!form || typeof form.entries !== 'function' || typeof form.getAll !== 'function') throw new TypeError('Expected form data');
  for (const [key, value] of form.entries()) {
    if (!knownFields.has(key) || typeof value !== 'string') throw new Error('Invalid preview field');
  }
  const payload = { schemaVersion: 1 };
  for (const [key, limit] of Object.entries(textLimits)) {
    const values = form.getAll(key);
    if (values.length > 1) throw new Error(`Duplicate field: ${key}`);
    const value = (values[0] ?? '').trim();
    if (value.length > limit || (key === 'name' && !value)) throw new Error(`Invalid field: ${key}`);
    payload[key] = value;
  }
  for (const [key, allowed] of Object.entries(singleOptions)) {
    const values = form.getAll(key);
    if (values.length > 1 || (values.length && values[0] !== '' && !allowed.includes(values[0]))) throw new Error(`Invalid field: ${key}`);
    payload[key] = values[0] || null;
  }
  for (const [key, allowed] of Object.entries(multipleOptions)) {
    const values = form.getAll(key);
    if (values.length > allowed.length || new Set(values).size !== values.length || values.some(v => !allowed.includes(v))) throw new Error(`Invalid field: ${key}`);
    payload[key] = values;
  }
  if (JSON.stringify(payload).length > 12000) throw new Error('Preview draft too large');
  return { service_key: 'store.setup', payload };
}
