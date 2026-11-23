// Strict decimal parsing for non-negative currency amounts; no floating-point rounding.
export function parseQuoteAmount(input) {
  if (typeof input !== 'string' || !/^\d{1,7}(?:\.\d{1,2})?$/.test(input.trim())) return null;
  const [whole, fraction = ''] = input.trim().split('.');
  const cents = Number(whole) * 100 + Number((fraction + '00').slice(0, 2));
  return Number.isSafeInteger(cents) && cents <= 100000000 ? cents : null;
}
