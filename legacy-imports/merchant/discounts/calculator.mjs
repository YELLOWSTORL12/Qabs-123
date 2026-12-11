// JavaScript transcription of Merchant calculateDiscount; see LICENSE and README.md.
export function calculateDiscount(discount, subtotalCents) {
  switch (discount.type) {
    case 'percentage': {
      let amount = Math.floor((subtotalCents * discount.value) / 100);
      if (discount.max_discount_cents !== null && amount > discount.max_discount_cents) {
        amount = discount.max_discount_cents;
      }
      return amount;
    }
    case 'fixed_amount': {
      return Math.min(discount.value, subtotalCents);
    }
    default:
      return 0;
  }
}
