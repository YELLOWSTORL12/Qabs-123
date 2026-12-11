import { calculateDiscount } from '../../legacy-imports/merchant/discounts/calculator.mjs';

// Untrusted sample values only, never for actual discounts or checkout.
export function demoDiscount({ type, value, subtotalMinor, maxDiscountMinor = null }) {
  const valid = (x) => Number.isSafeInteger(x) && x >= 0 && x <= 100000000;
  if (!['percentage', 'fixed_amount'].includes(type) || !valid(value) || !valid(subtotalMinor) ||
      (maxDiscountMinor !== null && !valid(maxDiscountMinor)) ||
      (type === 'percentage' && value > 100) || (type === 'fixed_amount' && maxDiscountMinor !== null)) {
    throw new Error('Invalid sample discount');
  }
  const discountMinor = calculateDiscount({ type, value, max_discount_cents: maxDiscountMinor }, subtotalMinor);
  return { discountMinor, totalMinor: subtotalMinor - discountMinor };
}
